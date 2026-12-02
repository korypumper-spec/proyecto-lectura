package com.unrespirolector.reader.data.local.entity

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "books",
    indices = [Index(value = ["fingerprint"], unique = true)]
)
data class BookEntity(
    @PrimaryKey val id: String,
    val fingerprint: String,
    val documentUri: String,
    val fileName: String,
    val title: String,
    val author: String,
    val format: String,
    val fileSizeBytes: Long,
    val coverCachePath: String? = null,
    val sourceKind: String,
    val status: String = "UNREAD",
    val isFavorite: Boolean = false,
    val totalUnits: Int = 1,
    val addedAt: Long,
    val lastOpenedAt: Long? = null,
    val startedAt: Long? = null,
    val finishedAt: Long? = null,
    val totalReadingSeconds: Long = 0L,
    val pagesReadCount: Int = 0,
    val isFileMissing: Boolean = false
)

@Entity(
    tableName = "reading_positions",
    foreignKeys = [
        ForeignKey(
            entity = BookEntity::class,
            parentColumns = ["id"],
            childColumns = ["bookId"],
            onDelete = ForeignKey.CASCADE
        )
    ]
)
data class ReadingPositionEntity(
    @PrimaryKey val bookId: String,
    val currentPage: Int = 1,
    val totalPages: Int = 1,
    val anchorOffset: Int = 0,
    val progressPercent: Float = 0f,
    val currentChapterTitle: String = "",
    val updatedAt: Long
)

@Entity(
    tableName = "reading_sessions",
    foreignKeys = [
        ForeignKey(
            entity = BookEntity::class,
            parentColumns = ["id"],
            childColumns = ["bookId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["bookId"]), Index(value = ["dateKey"])]
)
data class ReadingSessionEntity(
    @PrimaryKey val id: String,
    val bookId: String,
    val dateKey: String,
    val startedAt: Long,
    val endedAt: Long,
    val durationSeconds: Long,
    val uniquePagesRead: Int
)

@Entity(tableName = "daily_stats")
data class DailyStatEntity(
    @PrimaryKey val dateKey: String,
    val secondsRead: Long = 0L,
    val pagesRead: Int = 0,
    val sessionsCount: Int = 0
)

@Entity(tableName = "reading_goals")
data class ReadingGoalEntity(
    @PrimaryKey val id: Int = 1,
    val dailyMinutesGoal: Int = 20,
    val dailyPagesGoal: Int = 15,
    val monthlyBooksGoal: Int = 2,
    val annualBooksGoal: Int = 12,
    val challenge30DaysEnabled: Boolean = true,
    val challengeStartDate: String = ""
)
