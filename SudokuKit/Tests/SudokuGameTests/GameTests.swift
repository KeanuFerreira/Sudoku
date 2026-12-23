import Testing
import SudokuKit
@testable import SudokuGame

struct GameTests {
    @Test func startsFromTheGivens() {
        let givens = Grid("53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79")!
        let game = Game(puzzle: Puzzle(givens: givens, solution: SearchSolver.solution(of: givens)!, difficulty: .easy))
        #expect(game.grid == givens)
        #expect(!game.isStarted)
    }
}
