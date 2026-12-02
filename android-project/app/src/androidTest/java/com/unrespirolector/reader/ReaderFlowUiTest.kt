package com.unrespirolector.reader

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.unrespirolector.reader.ui.screens.AppSection
import com.unrespirolector.reader.ui.screens.HomeScreen
import com.unrespirolector.reader.ui.screens.MainAppScaffold
import com.unrespirolector.reader.ui.theme.UnRespiroLectorTheme
import org.junit.Rule
import org.junit.Test

class ReaderFlowUiTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    @Test
    fun homeScreen_displaysAppTitleAndEmptyImportActions() {
        composeTestRule.setContent {
            UnRespiroLectorTheme(darkTheme = false) {
                MainAppScaffold(
                    currentSection = AppSection.HOME,
                    onSelectSection = {}
                ) {
                    HomeScreen(
                        books = emptyList(),
                        dailyStats = emptyList(),
                        onOpenBook = { _, _ -> },
                        onPickFiles = {},
                        onPickFolder = {},
                        onNavigateSettings = {}
                    )
                }
            }
        }

        composeTestRule.onNodeWithText("Un Respiro Lector").assertIsDisplayed()
        composeTestRule.onNodeWithText("Agregar libro").assertIsDisplayed()
        composeTestRule.onNodeWithText("Biblioteca").assertIsDisplayed()
    }
}
