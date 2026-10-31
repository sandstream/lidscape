import Foundation

func extensionLog(_ message: String) {}

@main
struct ProbeBootstrapCheck {
    static let first = "00000000-0000-4000-8000-000000000001"
    static let second = "00000000-0000-4000-8000-000000000002"
    static let third = "00000000-0000-4000-8000-000000000003"
    static let content = "A2643CE4-826D-44D6-9B9F-D87CC004A16D"

    static func assignment(_ id: String, title: String = "Default", revision: UInt64 = 1) throws -> DisplayWallpaperAssignment {
        let entry = DisplayPlaylistEntry(contentUUID: content, kind: .metalScene,
            resourcePath: "scene.json", posterPath: "poster.png", title: title, durationSeconds: 0)
        return try DisplayWallpaperAssignment(displayUUID: id, entries: [entry], assignmentRevision: revision)
    }

    static func update(_ docs: URL, _ id: String, prefs: Data = Data("defaults".utf8)) throws {
        try ProbeBootstrap.withStateLock(docs: docs) {
            try ProbeBootstrap.writeStateLocked(docs: docs, defaults: [id: try assignment(id)], prefsData: prefs)
        }
    }

    static func manifest(_ docs: URL) throws -> WallpaperAssignmentManifest {
        try JSONDecoder().decode(WallpaperAssignmentManifest.self,
            from: Data(contentsOf: docs.appendingPathComponent("driftwood-assignments.json")))
    }

    static func checkFile(_ url: URL, equals expected: Data, _ message: String) throws {
        let actual = try Data(contentsOf: url)
        precondition(actual == expected, message)
    }

    static func main() throws {
        let args = CommandLine.arguments
        if args.count == 4 && args[1] == "child" {
            try update(URL(fileURLWithPath: args[2], isDirectory: true), args[3])
            return
        }
        let root = args.count == 3 && args[1] == "root"
            ? URL(fileURLWithPath: args[2], isDirectory: true)
            : FileManager.default.temporaryDirectory
        let docs = root.appendingPathComponent("lidscape-bootstrap-check-\(UUID())")
        try FileManager.default.createDirectory(at: docs, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: docs) }
        let manifestURL = docs.appendingPathComponent("driftwood-assignments.json")
        let prefsURL = docs.appendingPathComponent("driftwood-prefs.json")

        try update(docs, first)
        let original = try WallpaperAssignmentManifest(revision: 4, assignments: [first: assignment(first, title: "Custom", revision: 4)])
        try JSONEncoder().encode(original).write(to: manifestURL, options: .atomic)
        let customizedPrefs = Data("custom settings".utf8)
        try customizedPrefs.write(to: prefsURL, options: .atomic)
        let originalBytes = try Data(contentsOf: manifestURL)
        try update(docs, first)
        try checkFile(manifestURL, equals: originalBytes, "Restart changed an existing manifest")
        try checkFile(prefsURL, equals: customizedPrefs, "Restart changed existing preferences")

        try update(docs, second)
        let merged = try manifest(docs)
        precondition(merged.revision == 5 && merged.assignments[first] == original.assignments[first], "Existing display changed")
        precondition(merged.assignments[second]?.assignmentRevision == 5, "New display revision is incorrect")
        try merged.validate(successorTo: original)

        let bad = Data("not json".utf8)
        try bad.write(to: manifestURL, options: .atomic)
        do {
            try update(docs, first)
            fatalError("A corrupt manifest must fail")
        } catch {}
        try checkFile(manifestURL, equals: bad, "A corrupt manifest was overwritten")
        try checkFile(prefsURL, equals: customizedPrefs, "A corrupt manifest changed preferences")

        try JSONEncoder().encode(original).write(to: manifestURL, options: .atomic)
        let executable = URL(fileURLWithPath: args[0])
        let children = [second, third].map { id in
            let process = Process()
            process.executableURL = executable
            process.arguments = ["child", docs.path, id]
            return process
        }
        for child in children { try child.run() }
        for child in children {
            child.waitUntilExit()
            precondition(child.terminationStatus == 0, "A concurrent writer failed")
        }
        let concurrent = try manifest(docs)
        precondition(concurrent.revision == 6 && concurrent.assignments.count == 3, "Concurrent writers lost a display")
        precondition(concurrent.assignments[first] == original.assignments[first], "Concurrent writers changed an existing display")
        try checkFile(prefsURL, equals: customizedPrefs, "Concurrent writers changed preferences")

        let existing = docs.appendingPathComponent("existing")
        try Data("original".utf8).write(to: existing)
        try ProbeBootstrap.createIfMissing(Data("replacement".utf8), at: existing)
        try checkFile(existing, equals: Data("original".utf8), "Create replaced an existing file")
        let symlink = docs.appendingPathComponent("link")
        try FileManager.default.createSymbolicLink(at: symlink, withDestinationURL: existing)
        try ProbeBootstrap.createIfMissing(Data("replacement".utf8), at: symlink)
        try checkFile(existing, equals: Data("original".utf8), "Create followed an existing link")
        precondition(ProbeBootstrap.slotName(screenName: "Built-in Retina Display", index: 1) == "Lidscape (Built-in Retina Display)", "Slot name ignored the screen name")
        precondition(ProbeBootstrap.slotName(screenName: "  ", index: 1) == "Lidscape (Display 2)", "Blank screen name has no fallback")
        precondition(ProbeBootstrap.slotName(screenName: nil, index: 0) == "Lidscape (Display 1)", "Missing screen name has no fallback")
        let slot = docs.appendingPathComponent("slot.json")
        try Data("{\"displayName\":\"Lidscape (Display 2)\"}".utf8).write(to: slot)
        try ProbeBootstrap.replaceFile(Data("{\"displayName\":\"Lidscape (Studio)\"}".utf8), at: slot)
        try checkFile(slot, equals: Data("{\"displayName\":\"Lidscape (Studio)\"}".utf8), "Slot refresh kept the old name")
        print("Wallpaper bootstrap: OK")
    }
}
