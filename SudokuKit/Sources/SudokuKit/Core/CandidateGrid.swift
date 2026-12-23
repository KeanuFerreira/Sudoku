/// A board plus the digits still possible in each empty cell. Techniques read this and produce `Step`s.
public struct CandidateGrid: Hashable, Sendable {
    public private(set) var grid: Grid
    /// 81 sets, empty for cells that hold a digit.
    public private(set) var candidates: [DigitSet]

    /// Starts from the rules alone: every digit not already seen by the cell.
    public init(_ grid: Grid) {
        self.grid = grid
        candidates = Cell.all.map { grid[$0] == nil ? DigitSet.all.subtracting(grid.digitsSeen(by: $0)) : DigitSet() }
    }

    /// Starts from explicit candidates, dropping any that the rules already forbid.
    public init(_ grid: Grid, candidates: [DigitSet]) {
        self.init(grid)
        precondition(candidates.count == 81)
        for cell in Cell.all { self.candidates[cell.index] = self.candidates[cell.index].intersection(candidates[cell.index]) }
    }

    @inlinable public subscript(cell: Cell) -> DigitSet { candidates[cell.index] }

    public func cells(in house: House, allowing digit: Int) -> [Cell] {
        house.cells.filter { candidates[$0.index].contains(digit) }
    }

    /// True when some empty cell has nothing left to hold.
    public var isContradictory: Bool {
        Cell.all.contains { grid[$0] == nil && candidates[$0.index].isEmpty }
    }

    public mutating func place(_ digit: Int, in cell: Cell) {
        grid[cell] = digit
        candidates[cell.index] = DigitSet()
        for peer in cell.peers { candidates[peer.index].remove(digit) }
    }

    public mutating func eliminate(_ digit: Int, from cell: Cell) {
        candidates[cell.index].remove(digit)
    }

    public mutating func apply(_ step: Step) {
        for elimination in step.eliminations { eliminate(elimination.digit, from: elimination.cell) }
        for placement in step.placements { place(placement.digit, in: placement.cell) }
    }
}
