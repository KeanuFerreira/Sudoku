import SudokuGame
import SwiftUI

@main
struct SudokuApp: App {
    @State private var model = AppModel(file: AppModel.defaultFile)

    var body: some Scene {
        WindowGroup {
            Text("Sudoku").font(.largeTitle)
        }
    }
}
