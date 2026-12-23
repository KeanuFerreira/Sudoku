// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "SudokuKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "SudokuKit", targets: ["SudokuKit"]),
        .library(name: "SudokuGame", targets: ["SudokuGame"]),
    ],
    targets: [
        // Puzzle engine: grid, solver, techniques, generator. No UI or app state.
        .target(name: "SudokuKit"),
        // Playing a puzzle: notes, undo, selection, tips, saving. No SwiftUI, so it is testable anywhere.
        .target(name: "SudokuGame", dependencies: ["SudokuKit"]),
        .testTarget(name: "SudokuKitTests", dependencies: ["SudokuKit"]),
        .testTarget(name: "SudokuGameTests", dependencies: ["SudokuGame"]),
    ]
)
