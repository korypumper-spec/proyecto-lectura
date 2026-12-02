package com.unrespirolector.reader.data.local.dao

import androidx.room.Dao
import androidx.room.Embedded
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Relation
import androidx.room.Transaction
import androidx.room.Update
import com.unrespirolector.reader.data.local.entity.BookEntity
import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import com.unrespirolector.reader.data.local.entity.ReadingGoalEntity
import com.unrespirolector.reader.data.local.entity.ReadingPositionEntity
import com.unrespirolector.reader.data.local.entity.ReadingSessionEntity
import kotlinx.coroutines.flow.Flow

data class BookWithPosition(
    @Embedded val book: BookEntity,
    @Relation(
        parentColumn = "id",
        entityColumn = "bookId"
    )
    val position: ReadingPositionEntity?
)

@Dao
interface ReaderDao {

    @Transaction
    @Query("SELECT * FROM books ORDER BY COALESCE(lastOpenedAt, addedAt) DESC")
    fun observeAllBooksWithPosition(): Flow<List<BookWithPosition>>

    @Query("SELECT fingerprint FROM books")
    suspend fun getAllFingerprints(): List<String>

    @Query("SELECT * FROM books WHERE id = :bookId LIMIT 1")
    suspend fun getBookById(bookId: String): BookEntity?

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertBook(book: BookEntity): Long

    @Update
    suspend fun updateBook(book: BookEntity)

    @Query("DELETE FROM books WHERE id = :bookId")
    suspend fun deleteBookById(bookId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPosition(position: ReadingPositionEntity)

    @Query("SELECT * FROM reading_positions WHERE bookId = :bookId LIMIT 1")
    suspend fun getPosition(bookId: String): ReadingPositionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSession(session: ReadingSessionEntity)

    @Query("SELECT * FROM daily_stats WHERE dateKey = :dateKey LIMIT 1")
    suspend fun getDailyStat(dateKey: String): DailyStatEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDailyStat(stat: DailyStatEntity)

    @Query("SELECT * FROM daily_stats ORDER BY dateKey ASC")
    fun observeAllDailyStats(): Flow<List<DailyStatEntity>>

    @Query("SELECT * FROM reading_goals WHERE id = 1 LIMIT 1")
    fun observeGoals(): Flow<ReadingGoalEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGoals(goals: ReadingGoalEntity)

    @Transaction
    suspend fun insertBookWithInitialPosition(
        book: BookEntity,
        initialPosition: ReadingPositionEntity
    ) {
        insertBook(book)
        upsertPosition(initialPosition)
    }

    @Transaction
    suspend fun recordReadingPulse(
        updatedBook: BookEntity,
        position: ReadingPositionEntity,
        session: ReadingSessionEntity,
        deltaSeconds: Long,
        deltaPages: Int
    ) {
        updateBook(updatedBook)
        upsertPosition(position)
        upsertSession(session)
        val prev = getDailyStat(session.dateKey)
        val next = DailyStatEntity(
            dateKey = session.dateKey,
            secondsRead = (prev?.secondsRead ?: 0L) + deltaSeconds.coerceAtLeast(0L),
            pagesRead = (prev?.pagesRead ?: 0) + deltaPages.coerceAtLeast(0),
            sessionsCount = prev?.sessionsCount ?: 1
        )
        upsertDailyStat(next)
    }
}
