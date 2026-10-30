//! Filesystem operations for an independently packaged wallpaper host.
//!
//! The caller must establish whether the wallpaper is selected. This module
//! cannot inspect or change macOS wallpaper settings, register extensions, or
//! restore a previous wallpaper. Do not wire it into a UI until those flows
//! have been verified on macOS.

use std::ffi::CString;
use std::fs;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};

pub const BUNDLE_ID: &str = "se.sandstream.lidscape.websensorprobe";
pub const TEAM_ID: &str = "VDE8E369XE";
// Require an Apple-issued Developer ID Application certificate as well as the
// team and identifier. A self-signed certificate can claim the same fields.
fn signing_requirement() -> String {
    format!("=anchor apple generic and identifier \"{BUNDLE_ID}\" and certificate leaf[subject.OU] = \"{TEAM_ID}\" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists")
}
const APP_NAME: &str = "Lidscape Wallpaper.app";
static NONCE: AtomicU64 = AtomicU64::new(0);

/// `Unused` requires evidence for all displays and spaces, not a guess.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum WallpaperUse {
    Unused,
    InUse,
    Unknown,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Installation {
    Missing,
    Owned,
    Other,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct WallpaperStatus {
    pub installation: Installation,
    /// Selection cannot be determined by this filesystem component.
    pub selected: WallpaperUse,
}

/// Validates ownership before an existing app is moved or removed.
pub trait BundleVerifier {
    fn verify(&self, bundle: &Path) -> Result<(), String>;
}

/// Verify the complete signature against an Apple Developer ID requirement.
pub struct MacBundleVerifier;

impl BundleVerifier for MacBundleVerifier {
    fn verify(&self, bundle: &Path) -> Result<(), String> {
        require_real_directory(bundle)?;
        let verified = Command::new("/usr/bin/codesign")
            .args([
                "--verify",
                "--deep",
                "--strict",
                "-R",
                &signing_requirement(),
            ])
            .arg(bundle)
            .output()
            .map_err(|e| format!("Cannot run codesign: {e}"))?;
        if !verified.status.success() {
            return Err(
                "The wallpaper app does not have a valid Lidscape Developer ID signature".into(),
            );
        }
        Ok(())
    }
}

fn require_real_directory(path: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path).map_err(|e| format!("Cannot inspect app: {e}"))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err("The wallpaper app must be a real directory".into());
    }
    Ok(())
}

fn path_exists(path: &Path) -> Result<bool, String> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(format!("Cannot inspect app location: {e}")),
    }
}

fn require_unused(usage: WallpaperUse) -> Result<(), String> {
    if usage != WallpaperUse::Unused {
        return Err("Select another wallpaper on all displays before changing this app".into());
    }
    Ok(())
}

// Prevent a newly created destination from being overwritten between checks.
// This module targets macOS and requires its exclusive rename operation.
fn rename_exclusive(from: &Path, to: &Path) -> io::Result<()> {
    unsafe extern "C" {
        fn renamex_np(from: *const i8, to: *const i8, flags: u32) -> i32;
    }
    let from = CString::new(from.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "Invalid source path"))?;
    let to = CString::new(to.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "Invalid destination path"))?;
    // RENAME_EXCL fails if the destination already exists.
    let result = unsafe { renamex_np(from.as_ptr(), to.as_ptr(), 0x0000_0004) };
    if result == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// Stages a complete copy before moving an existing app. The target path is
/// fixed within the supplied Applications directory.
pub struct Installer<V> {
    applications: PathBuf,
    verifier: V,
}

impl<V: BundleVerifier> Installer<V> {
    pub fn new(applications: PathBuf, verifier: V) -> Result<Self, String> {
        require_real_directory(&applications)?;
        Ok(Self {
            applications,
            verifier,
        })
    }

    pub fn installed_path(&self) -> PathBuf {
        self.applications.join(APP_NAME)
    }

    pub fn status(&self) -> Result<WallpaperStatus, String> {
        let target = self.installed_path();
        let installation = if !path_exists(&target)? {
            Installation::Missing
        } else if self.verifier.verify(&target).is_ok() {
            Installation::Owned
        } else {
            Installation::Other
        };
        Ok(WallpaperStatus {
            installation,
            selected: WallpaperUse::Unknown,
        })
    }

    /// Installs a new app or updates an owned app. The caller must establish
    /// that an existing wallpaper is unused. No system setting is changed.
    pub fn install(&self, source: &Path, usage: WallpaperUse) -> Result<(), String> {
        self.verifier.verify(source)?;
        let target = self.installed_path();
        let replacing = path_exists(&target)?;
        if replacing {
            require_unused(usage)?;
            self.verifier.verify(&target)?;
        }
        let transaction = self.transaction_dir()?;
        let staged = transaction.join("new.app");
        let backup = transaction.join("previous.app");
        let result = (|| {
            let copied = Command::new("/usr/bin/ditto")
                .arg(source)
                .arg(&staged)
                .status()
                .map_err(|e| format!("Cannot copy wallpaper app: {e}"))?;
            if !copied.success() {
                return Err("Cannot copy wallpaper app".into());
            }
            self.verifier.verify(&staged)?;
            if replacing {
                rename_exclusive(&target, &backup)
                    .map_err(|e| format!("Cannot preserve previous app: {e}"))?;
            } else if path_exists(&target)? {
                return Err("Another app appeared at the installation location".into());
            }
            if let Err(error) = rename_exclusive(&staged, &target) {
                if replacing {
                    if let Err(restore) = rename_exclusive(&backup, &target) {
                        return Err(format!(
                            "Cannot install app: {error}. Previous app remains at {}: {restore}",
                            backup.display()
                        ));
                    }
                }
                return Err(format!("Cannot install app: {error}"));
            }
            if replacing {
                // Verify ownership again before removing the preserved copy.
                self.verifier.verify(&backup)?;
                fs::remove_dir_all(&backup).map_err(|e| {
                    format!(
                        "Installed app, but could not remove backup at {}: {e}",
                        backup.display()
                    )
                })?;
            }
            Ok(())
        })();
        // Never remove a backup left after a failed restore.
        if !path_exists(&backup)? {
            let _ = fs::remove_dir_all(&transaction);
        }
        result
    }

    /// Removes only an owned app. Selection and extension registration are
    /// outside this module, so an unknown or active selection is refused.
    pub fn remove(&self, usage: WallpaperUse) -> Result<(), String> {
        let target = self.installed_path();
        if !path_exists(&target)? {
            return Ok(());
        }
        require_unused(usage)?;
        self.verifier.verify(&target)?;
        fs::remove_dir_all(&target).map_err(|e| format!("Cannot remove wallpaper app: {e}"))
    }

    fn transaction_dir(&self) -> Result<PathBuf, String> {
        for _ in 0..32 {
            let id = NONCE.fetch_add(1, Ordering::Relaxed);
            let path = self
                .applications
                .join(format!(".lidscape-wallpaper-{}-{id}", std::process::id()));
            match fs::create_dir(&path) {
                Ok(()) => return Ok(path),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
                Err(e) => return Err(format!("Cannot prepare app installation: {e}")),
            }
        }
        Err("Cannot allocate a temporary installation directory".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    struct FakeVerifier;
    impl BundleVerifier for FakeVerifier {
        fn verify(&self, bundle: &Path) -> Result<(), String> {
            require_real_directory(bundle)?;
            match fs::read_to_string(bundle.join("owner")) {
                Ok(id) if id == BUNDLE_ID => Ok(()),
                _ => Err("Foreign app".into()),
            }
        }
    }

    struct Fixture {
        root: PathBuf,
        source: PathBuf,
    }
    impl Fixture {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!(
                "lidscape-install-test-{}-{}",
                std::process::id(),
                NONCE.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&root).unwrap();
            let source = root.join("source.app");
            fs::create_dir(&source).unwrap();
            fs::write(source.join("owner"), BUNDLE_ID).unwrap();
            fs::write(source.join("version"), "one").unwrap();
            Self { root, source }
        }
        fn installer(&self) -> Installer<FakeVerifier> {
            Installer::new(self.root.clone(), FakeVerifier).unwrap()
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.root).unwrap();
        }
    }

    #[test]
    fn install_update_and_remove_owned_app() {
        let fixture = Fixture::new();
        let installer = fixture.installer();
        assert_eq!(
            installer.status().unwrap(),
            WallpaperStatus {
                installation: Installation::Missing,
                selected: WallpaperUse::Unknown
            }
        );
        installer
            .install(&fixture.source, WallpaperUse::Unknown)
            .unwrap();
        assert_eq!(
            installer.status().unwrap(),
            WallpaperStatus {
                installation: Installation::Owned,
                selected: WallpaperUse::Unknown
            }
        );
        assert_eq!(
            fs::read_to_string(installer.installed_path().join("version")).unwrap(),
            "one"
        );
        fs::write(fixture.source.join("version"), "two").unwrap();
        assert!(installer
            .install(&fixture.source, WallpaperUse::Unknown)
            .is_err());
        assert!(installer
            .install(&fixture.source, WallpaperUse::InUse)
            .is_err());
        assert_eq!(
            fs::read_to_string(installer.installed_path().join("version")).unwrap(),
            "one"
        );
        installer
            .install(&fixture.source, WallpaperUse::Unused)
            .unwrap();
        assert_eq!(
            fs::read_to_string(installer.installed_path().join("version")).unwrap(),
            "two"
        );
        assert!(installer.remove(WallpaperUse::Unknown).is_err());
        assert!(installer.remove(WallpaperUse::InUse).is_err());
        installer.remove(WallpaperUse::Unused).unwrap();
        assert!(!installer.installed_path().exists());
        installer.remove(WallpaperUse::Unknown).unwrap();
    }

    #[test]
    fn refuses_foreign_app_and_symlink_without_modifying_them() {
        let fixture = Fixture::new();
        let installer = fixture.installer();
        let target = installer.installed_path();
        fs::create_dir(&target).unwrap();
        fs::write(target.join("owner"), "other").unwrap();
        assert_eq!(
            installer.status().unwrap(),
            WallpaperStatus {
                installation: Installation::Other,
                selected: WallpaperUse::Unknown
            }
        );
        assert!(installer
            .install(&fixture.source, WallpaperUse::Unused)
            .is_err());
        assert!(installer.remove(WallpaperUse::Unused).is_err());
        assert_eq!(fs::read_to_string(target.join("owner")).unwrap(), "other");
        fs::remove_dir_all(&target).unwrap();
        symlink(&fixture.source, &target).unwrap();
        assert!(installer
            .install(&fixture.source, WallpaperUse::Unused)
            .is_err());
        assert!(installer.remove(WallpaperUse::Unused).is_err());
        assert!(fs::symlink_metadata(&target)
            .unwrap()
            .file_type()
            .is_symlink());
        assert_eq!(
            fs::read_to_string(fixture.source.join("version")).unwrap(),
            "one"
        );
    }

    #[test]
    fn refuses_invalid_source_before_changing_the_installed_app() {
        let fixture = Fixture::new();
        let installer = fixture.installer();
        installer
            .install(&fixture.source, WallpaperUse::Unknown)
            .unwrap();
        fs::write(fixture.source.join("owner"), "foreign").unwrap();
        assert!(installer
            .install(&fixture.source, WallpaperUse::Unused)
            .is_err());
        assert_eq!(
            fs::read_to_string(installer.installed_path().join("version")).unwrap(),
            "one"
        );
    }

    #[test]
    fn refuses_ad_hoc_signature() {
        let fixture = Fixture::new();
        fs::remove_file(fixture.source.join("owner")).unwrap();
        fs::remove_file(fixture.source.join("version")).unwrap();
        let contents = fixture.source.join("Contents");
        fs::create_dir_all(contents.join("MacOS")).unwrap();
        fs::copy("/usr/bin/true", contents.join("MacOS/test")).unwrap();
        fs::write(contents.join("Info.plist"), format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><plist version=\"1.0\"><dict><key>CFBundleIdentifier</key><string>{BUNDLE_ID}</string><key>CFBundleExecutable</key><string>test</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>")).unwrap();
        let signed = Command::new("/usr/bin/codesign")
            .args(["--force", "--sign", "-"])
            .arg(&fixture.source)
            .output()
            .unwrap();
        assert!(
            signed.status.success(),
            "{}",
            String::from_utf8_lossy(&signed.stderr)
        );
        let signature_valid = Command::new("/usr/bin/codesign")
            .args(["--verify", "--deep", "--strict"])
            .arg(&fixture.source)
            .status()
            .unwrap();
        assert!(signature_valid.success());
        let details = Command::new("/usr/bin/codesign")
            .args(["-dv", "--verbose=4"])
            .arg(&fixture.source)
            .output()
            .unwrap();
        assert!(String::from_utf8_lossy(&details.stderr)
            .lines()
            .any(|line| line == format!("Identifier={BUNDLE_ID}")));
        assert!(MacBundleVerifier.verify(&fixture.source).is_err());
    }

    #[test]
    #[ignore = "requires LIDSCAPE_INSTALL_TEST_SIGNED_APP"]
    fn verifies_supplied_signed_probe_when_available() {
        let path = std::env::var_os("LIDSCAPE_INSTALL_TEST_SIGNED_APP").expect("signed probe path");
        MacBundleVerifier.verify(Path::new(&path)).unwrap();
        for rule in [
            format!("=anchor apple generic and identifier \"wrong.bundle.identifier\" and certificate leaf[subject.OU] = \"{TEAM_ID}\""),
            format!("=anchor apple generic and identifier \"{BUNDLE_ID}\" and certificate leaf[subject.OU] = \"WRONGTEAM0\""),
        ] {
            let result = Command::new("/usr/bin/codesign")
                .args(["--verify", "--deep", "--strict", "-R", &rule])
                .arg(&path)
                .output()
                .unwrap();
            assert!(!result.status.success());
        }
    }

    #[test]
    #[ignore = "requires LIDSCAPE_INSTALL_TEST_SIGNED_APP"]
    fn copies_signed_probe_when_available() {
        {
            let path =
                std::env::var_os("LIDSCAPE_INSTALL_TEST_SIGNED_APP").expect("signed probe path");
            let fixture = Fixture::new();
            let installer = Installer::new(fixture.root.clone(), MacBundleVerifier).unwrap();
            installer
                .install(Path::new(&path), WallpaperUse::Unknown)
                .unwrap();
            assert_eq!(
                installer.status().unwrap().installation,
                Installation::Owned
            );
            // The temporary copy was never registered or selected.
            installer
                .install(Path::new(&path), WallpaperUse::Unused)
                .unwrap();
            installer.remove(WallpaperUse::Unused).unwrap();
            assert_eq!(
                installer.status().unwrap().installation,
                Installation::Missing
            );
        }
    }

    #[test]
    #[ignore = "requires LIDSCAPE_INSTALL_TEST_SIGNED_APP"]
    fn rejects_modified_signed_probe() {
        let path = std::env::var_os("LIDSCAPE_INSTALL_TEST_SIGNED_APP").expect("signed probe path");
        let fixture = Fixture::new();
        let copy = fixture.root.join("modified.app");
        assert!(Command::new("/usr/bin/ditto")
            .arg(&path)
            .arg(&copy)
            .status()
            .unwrap()
            .success());
        MacBundleVerifier.verify(&copy).unwrap();
        let info = copy.join("Contents/Info.plist");
        let mut data = fs::read(&info).unwrap();
        data.push(b' ');
        fs::write(info, data).unwrap();
        assert!(MacBundleVerifier.verify(&copy).is_err());
    }
}
