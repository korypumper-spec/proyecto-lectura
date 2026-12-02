package com.unrespirolector.reader

import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import com.unrespirolector.reader.domain.stats.ReadingStatsCalculator
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class ReadingStatsCalculatorTest {

    @Test
    fun progressPercent_clampsBetweenZeroAndHundred() {
        assertEquals(0f, ReadingStatsCalculator.calculateProgressPercent(0, 100), 0.01f)
        assertEquals(32.9f, ReadingStatsCalculator.calculateProgressPercent(125, 380), 0.1f)
        assertEquals(100f, ReadingStatsCalculator.calculateProgressPercent(400, 380), 0.01f)
        assertEquals(0f, ReadingStatsCalculator.calculateProgressPercent(10, 0), 0.01f)
    }

    @Test
    fun streaks_computesCurrentAndMaxCorrectly() {
        val today = LocalDate.of(2026, 5, 10)
        val stats = listOf(
            DailyStatEntity("2026-05-01", secondsRead = 600, pagesRead = 10, sessionsCount = 1),
            DailyStatEntity("2026-05-02", secondsRead = 900, pagesRead = 12, sessionsCount = 1),
            DailyStatEntity("2026-05-03", secondsRead = 700, pagesRead = 8, sessionsCount = 1),
            DailyStatEntity("2026-05-09", secondsRead = 500, pagesRead = 5, sessionsCount = 1),
            DailyStatEntity("2026-05-10", secondsRead = 450, pagesRead = 6, sessionsCount = 1)
        )
        val result = ReadingStatsCalculator.calculateStreaks(stats, today)
        assertEquals(2, result.currentStreak)
        assertEquals(3, result.maxStreak)
    }
}
