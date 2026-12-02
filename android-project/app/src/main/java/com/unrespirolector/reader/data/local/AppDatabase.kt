package com.unrespirolector.reader.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.unrespirolector.reader.data.local.dao.ReaderDao
import com.unrespirolector.reader.data.local.entity.BookEntity
import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import com.unrespirolector.reader.data.local.entity.ReadingGoalEntity
import com.unrespirolector.reader.data.local.entity.ReadingPositionEntity
import com.unrespirolector.reader.data.local.entity.ReadingSessionEntity

@Database(
    entities = [
        BookEntity::class,
        ReadingPositionEntity::class,
        ReadingSessionEntity::class,
        DailyStatEntity::class,
        ReadingGoalEntity::class
    ],
    version = 1,
    exportSchema = true
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun readerDao(): ReaderDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                // Preparado para futuras migraciones sin pérdida de datos locales
            }
        }

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "un_respiro_lector.db"
                )
                    .addMigrations(MIGRATION_1_2)
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
