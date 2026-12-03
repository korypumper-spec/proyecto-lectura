package com.unrespirolector.reader.domain.stats

import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt

object ReadingStatsCalculator {

    private val dateFormatter = DateTimeFormatter.ISO_LOCAL_DATE

    fun todayKey(date: LocalDate = LocalDate.now()): String = date.format(dateFormatter)

    /**
     * Porcentaje de lectura = (posición actual / posición total) × 100
     * Limitado estrictamente entre 0% y 100%.
     */
    
    fun calculateProgressPercent(currentPosition: Int, totalPositions: Int): Float {
    if (totalPositions <= 0 || currentPosition <= 0) return 0f

    val raw = (currentPosition.toDouble() / totalPositions.toDouble()) * 100.0
    val clamped = raw.coerceIn(0.0, 100.0)

    return (clamped * 10.0).roundToInt() / 10f
}


    data class StreakSummary(val currentStreak: Int, val maxStreak: Int)

    fun calculateStreaks(
        dailyStats: List<DailyStatEntity>,
        today: LocalDate = LocalDate.now()
    ): StreakSummary {
        val activeDates = dailyStats
            .filter { it.secondsRead > 0L || it.pagesRead > 0 }
            .mapNotNull { runCatching { LocalDate.parse(it.dateKey, dateFormatter) }.getOrNull() }
            .toSet()

        if (activeDates.isEmpty()) return StreakSummary(0, 0)

        var currentStreak = 0
        var cursor = if (activeDates.contains(today)) today else today.minusDays(1)
        if (activeDates.contains(cursor)) {
            while (activeDates.contains(cursor)) {
                currentStreak += 1
                cursor = cursor.minusDays(1)
            }
        }

        val sorted = activeDates.sorted()
        var maxStreak = 1
        var run = 1
        for (i in 1 until sorted.size) {
            if (sorted[i - 1].plusDays(1) == sorted[i]) {
                run += 1
                if (run > maxStreak) maxStreak = run
            } else {
                run = 1
            }
        }

        return StreakSummary(currentStreak, maxStreak)
    }

    fun estimateRemainingMinutes(
        currentPage: Int,
        totalPages: Int,
        bookSecondsRead: Long,
        bookPagesRead: Int,
        globalPagesPerHour: Double
    ): Int? {
        if (totalPages <= 0 || currentPage >= totalPages) return 0
        val remaining = (totalPages - currentPage).coerceAtLeast(0)
        val bookSpeed = if (bookSecondsRead >= 120L && bookPagesRead > 0) {
            bookPagesRead / (bookSecondsRead / 3600.0)
        } else 0.0
        val speed = when {
            bookSpeed > 0.0 -> bookSpeed
            globalPagesPerHour > 0.0 -> globalPagesPerHour
            else -> 32.0
        }
        return ((remaining / speed) * 60.0).toInt().coerceAtLeast(1)
    }
}
