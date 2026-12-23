import Testing
@testable import SudokuKit

struct SearchSolverTests {
    static let puzzle = Grid("53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79")!
    static let solution = Grid("534678912672195348198342567859761423426853791713924856961537284287419635345286179")!

    @Test func solvesAKnownPuzzle() {
        #expect(SearchSolver.solution(of: Self.puzzle) == Self.solution)
        #expect(SearchSolver.hasUniqueSolution(Self.puzzle))
        #expect(Self.solution.isSolved)
    }

    @Test func countsSeveralAndNoSolutions() {
        #expect(SearchSolver.solutionCount(of: Grid(), limit: 5) == 5)
        var broken = Self.puzzle
        broken[Cell(row: 0, column: 2)] = 5
        #expect(SearchSolver.solutionCount(of: broken) == 0)
        #expect(SearchSolver.solution(of: broken) == nil)
    }
}
