/// Solves by search rather than by human logic. Used to prove that a puzzle has exactly one solution.
public enum SearchSolver {
    public static func solution(of grid: Grid) -> Grid? {
        var search = Search(grid)
        return search?.run(limit: 1) == 1 ? search?.firstSolution : nil
    }

    /// Counts solutions, stopping at `limit`.
    public static func solutionCount(of grid: Grid, limit: Int = 2) -> Int {
        var search = Search(grid)
        return search?.run(limit: limit) ?? 0
    }

    public static func hasUniqueSolution(_ grid: Grid) -> Bool { solutionCount(of: grid) == 1 }

    private struct Search {
        var values: [UInt8]
        var rows = [UInt16](repeating: 0, count: 9)
        var columns = [UInt16](repeating: 0, count: 9)
        var boxes = [UInt16](repeating: 0, count: 9)
        var empty: [Int] = []
        var found = 0
        var firstSolution: Grid?

        /// Nil when the givens already break the rules.
        init?(_ grid: Grid) {
            values = grid.storage
            for i in 0..<81 {
                guard values[i] != 0 else { empty.append(i); continue }
                let bit: UInt16 = 1 << UInt16(values[i] - 1)
                let (r, c) = (i / 9, i % 9), b = r / 3 * 3 + c / 3
                guard (rows[r] | columns[c] | boxes[b]) & bit == 0 else { return nil }
                rows[r] |= bit; columns[c] |= bit; boxes[b] |= bit
            }
        }

        mutating func run(limit: Int) -> Int {
            search(from: 0, limit: limit)
            return found
        }

        /// Always fills the most constrained empty cell next. `empty[..<depth]` are the ones already filled.
        private mutating func search(from depth: Int, limit: Int) {
            guard depth < empty.count else {
                found += 1
                if firstSolution == nil {
                    var grid = Grid()
                    for i in 0..<81 { grid[Cell(i)] = Int(values[i]) }
                    firstSolution = grid
                }
                return
            }
            var best = depth, bestMask: UInt16 = 0, bestCount = 10
            for k in depth..<empty.count {
                let i = empty[k], r = i / 9, c = i % 9
                let mask = ~(rows[r] | columns[c] | boxes[r / 3 * 3 + c / 3]) & 0x1FF
                let count = mask.nonzeroBitCount
                if count < bestCount {
                    (best, bestMask, bestCount) = (k, mask, count)
                    if count <= 1 { break }
                }
            }
            guard bestCount > 0 else { return }
            empty.swapAt(depth, best)
            let i = empty[depth], r = i / 9, c = i % 9, b = r / 3 * 3 + c / 3
            while bestMask != 0 {
                let bit = bestMask & (~bestMask &+ 1)
                bestMask ^= bit
                values[i] = UInt8(bit.trailingZeroBitCount + 1)
                rows[r] |= bit; columns[c] |= bit; boxes[b] |= bit
                search(from: depth + 1, limit: limit)
                rows[r] ^= bit; columns[c] ^= bit; boxes[b] ^= bit
                if found >= limit { break }
            }
            values[i] = 0
            empty.swapAt(depth, best)
        }
    }
}
