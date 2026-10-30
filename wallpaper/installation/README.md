# Wallpaper installation component

This component prepares filesystem operations for a separate wallpaper host app. It is not connected to Lidscape's user interface and is not an installer release.

It copies a verified app to a fixed name in an Applications directory. It checks the complete signature against an Apple anchor, Developer ID certificate, bundle identifier, and signing team. It stages and checks the copy before an update. It refuses foreign bundles and symbolic links. It uses an exclusive rename to avoid replacing a destination created during the operation.

Status reports whether the target is missing, owned, or another app. The selected wallpaper is always reported as unknown. Updates and removal require the caller to provide evidence that the wallpaper is not selected on any display or space. The component does not obtain that evidence itself.

The component does not register or unregister an extension, choose a wallpaper, restore the previous wallpaper, or restart a running extension. macOS can rediscover an extension in an installed app. The integration must handle discovery, active wallpaper selection, update lifecycle, and safe removal before this component is exposed to users. The bundle identifier is for the current development probe and must change for a release.

Run the isolated filesystem checks on macOS:

```sh
sh wallpaper/installation/test.sh
```

The tests use temporary directories. They do not change System Settings or the selected wallpaper. Most checks use a test verifier. The ad hoc signature check uses macOS `codesign`. Set `LIDSCAPE_INSTALL_TEST_SIGNED_APP` to a Developer ID signed probe app to also check a real signature, wrong requirements, and a modified copy.
