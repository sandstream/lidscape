import AppKit
import CoreGraphics
import Foundation

@main
struct WallpaperDisplayNamesCheck {
    @MainActor
    static func main() {
        let a = "00000000-0000-4000-8000-000000000001"
        let b = "00000000-0000-4000-8000-000000000002"
        let c = "00000000-0000-4000-8000-000000000003"
        let slots = [
            WallpaperDisplayLabelInput(displayUUID: b, fallback: "Glugg (Display 2)"),
            WallpaperDisplayLabelInput(displayUUID: a, fallback: "Glugg (Display 1)"),
            WallpaperDisplayLabelInput(displayUUID: c, fallback: "Glugg (Display 3)"),
        ]

        let labels = wallpaperDisplayLabels(slots, screenNames: [
            a: " Inbyggd Retina-skärm ", b: "Dell U2723", c: "  ",
        ])
        precondition(labels[a] == "Glugg (Inbyggd Retina-skärm)")
        precondition(labels[b] == "Glugg (Dell U2723)")
        precondition(labels[c] == "Glugg (Display 3)")
        precondition(Set(labels.keys) == Set([a, b, c]), "Display identifiers changed")

        let duplicates = wallpaperDisplayLabels(slots, screenNames: [
            a: "Dell U2723", b: "Dell U2723",
        ])
        precondition(duplicates[a] == "Glugg (Dell U2723) [1]")
        precondition(duplicates[b] == "Glugg (Dell U2723) [2]")
        precondition(duplicates[c] == "Glugg (Display 3)")
        let reverse = wallpaperDisplayLabels(Array(slots.reversed()), screenNames: [
            a: "Dell U2723", b: "Dell U2723",
        ])
        precondition(reverse == duplicates, "Labels changed when enumeration order changed")

        let collisions = wallpaperDisplayLabels(slots, screenNames: [
            a: "Display 3", b: "Display 3",
        ])
        precondition(Set(collisions.values.map { $0.lowercased() }).count == 3,
            "A fallback label collided with a real screen name")
        let collidingFallback = [
            WallpaperDisplayLabelInput(displayUUID: a, fallback: "Glugg (Display 3) [1]"),
            WallpaperDisplayLabelInput(displayUUID: b, fallback: "unused"),
            WallpaperDisplayLabelInput(displayUUID: c, fallback: "unused"),
        ]
        let numberedCollision = wallpaperDisplayLabels(collidingFallback, screenNames: [
            b: "Display 3", c: "Display 3",
        ])
        precondition(Set(numberedCollision.values.map { $0.lowercased() }).count == 3,
            "A numbered label collided with an existing fallback")
        let missingFallback = wallpaperDisplayLabels(
            [WallpaperDisplayLabelInput(displayUUID: a, fallback: "  ")], screenNames: [:]
        )
        precondition(missingFallback[a] == "Glugg (Display)")

        // On a machine with a screen, exercise the real AppKit to CoreGraphics mapping.
        let names = currentWallpaperDisplayNames()
        for screen in NSScreen.screens {
            guard let number = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber,
                  let uuid = CGDisplayCreateUUIDFromDisplayID(number.uint32Value)?.takeRetainedValue(),
                  let value = CFUUIDCreateString(nil, uuid),
                  let id = WallpaperDisplayUUID.normalized(value as String) else { continue }
            precondition(names[id] == screen.localizedName, "The screen name did not match its UUID")
        }
        print("Wallpaper display names: OK")
    }
}
