import XCTest

@MainActor
final class SudokuUITests: XCTestCase {
    override func setUp() async throws { continueAfterFailure = false }

    func testLaunches() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["Sudoku"].waitForExistence(timeout: 20))
        capture("launch")
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
