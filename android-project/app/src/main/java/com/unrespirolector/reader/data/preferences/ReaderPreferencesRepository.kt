package com.unrespirolector.reader.data.preferences

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.readerDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "reader_preferences"
)

data class ReaderPreferences(
    val onboardingSeen: Boolean = false,
    val appDarkMode: Boolean = false,
    val readerThemeMode: String = "light", // light, sepia, night
    val nightPreset: String = "charcoal", // charcoal, amoled, amber, slate, custom
    val customNightBgHex: String = "#121316",
    val customNightTextHex: String = "#D8D4C9",
    val nightWarmthPercent: Int = 18,
    val brightnessPercent: Int = 100,
    val fontFamily: String = "serif",
    val fontSizeSp: Float = 18f,
    val lineHeightMultiplier: Float = 1.6f,
    val marginHorizontalDp: Int = 24,
    val textAlign: String = "justify",
    val pageTurnMode: String = "curl", // curl, slide, none
    val continuousScroll: Boolean = false,
    val showNavButtons: Boolean = true,
    val fitMode: String = "fit_width", // fit_width, fit_page, custom
    val zoomScale: Float = 1.0f,
    val showAdBanner: Boolean = true
)

class ReaderPreferencesRepository(private val context: Context) {

    private object Keys {
        val ONBOARDING_SEEN = booleanPreferencesKey("onboarding_seen")
        val APP_DARK_MODE = booleanPreferencesKey("app_dark_mode")
        val READER_THEME_MODE = stringPreferencesKey("reader_theme_mode")
        val NIGHT_PRESET = stringPreferencesKey("night_preset")
        val CUSTOM_NIGHT_BG = stringPreferencesKey("custom_night_bg")
        val CUSTOM_NIGHT_TEXT = stringPreferencesKey("custom_night_text")
        val NIGHT_WARMTH = intPreferencesKey("night_warmth")
        val BRIGHTNESS = intPreferencesKey("brightness")
        val FONT_FAMILY = stringPreferencesKey("font_family")
        val FONT_SIZE = floatPreferencesKey("font_size")
        val LINE_HEIGHT = floatPreferencesKey("line_height")
        val MARGIN_DP = intPreferencesKey("margin_dp")
        val TEXT_ALIGN = stringPreferencesKey("text_align")
        val PAGE_TURN_MODE = stringPreferencesKey("page_turn_mode")
        val CONTINUOUS_SCROLL = booleanPreferencesKey("continuous_scroll")
        val SHOW_NAV_BUTTONS = booleanPreferencesKey("show_nav_buttons")
        val FIT_MODE = stringPreferencesKey("fit_mode")
        val ZOOM_SCALE = floatPreferencesKey("zoom_scale")
        val SHOW_AD_BANNER = booleanPreferencesKey("show_ad_banner")
    }

    val preferencesFlow: Flow<ReaderPreferences> = context.readerDataStore.data.map { prefs ->
        ReaderPreferences(
            onboardingSeen = prefs[Keys.ONBOARDING_SEEN] ?: false,
            appDarkMode = prefs[Keys.APP_DARK_MODE] ?: false,
            readerThemeMode = prefs[Keys.READER_THEME_MODE] ?: "light",
            nightPreset = prefs[Keys.NIGHT_PRESET] ?: "charcoal",
            customNightBgHex = prefs[Keys.CUSTOM_NIGHT_BG] ?: "#121316",
            customNightTextHex = prefs[Keys.CUSTOM_NIGHT_TEXT] ?: "#D8D4C9",
            nightWarmthPercent = prefs[Keys.NIGHT_WARMTH] ?: 18,
            brightnessPercent = prefs[Keys.BRIGHTNESS] ?: 100,
            fontFamily = prefs[Keys.FONT_FAMILY] ?: "serif",
            fontSizeSp = prefs[Keys.FONT_SIZE] ?: 18f,
            lineHeightMultiplier = prefs[Keys.LINE_HEIGHT] ?: 1.6f,
            marginHorizontalDp = prefs[Keys.MARGIN_DP] ?: 24,
            textAlign = prefs[Keys.TEXT_ALIGN] ?: "justify",
            pageTurnMode = prefs[Keys.PAGE_TURN_MODE] ?: "curl",
            continuousScroll = prefs[Keys.CONTINUOUS_SCROLL] ?: false,
            showNavButtons = prefs[Keys.SHOW_NAV_BUTTONS] ?: true,
            fitMode = prefs[Keys.FIT_MODE] ?: "fit_width",
            zoomScale = prefs[Keys.ZOOM_SCALE] ?: 1.0f,
            showAdBanner = prefs[Keys.SHOW_AD_BANNER] ?: true
        )
    }

    suspend fun update(transform: (ReaderPreferences) -> ReaderPreferences) {
        context.readerDataStore.edit { prefs ->
            val current = ReaderPreferences(
                onboardingSeen = prefs[Keys.ONBOARDING_SEEN] ?: false,
                appDarkMode = prefs[Keys.APP_DARK_MODE] ?: false,
                readerThemeMode = prefs[Keys.READER_THEME_MODE] ?: "light",
                nightPreset = prefs[Keys.NIGHT_PRESET] ?: "charcoal",
                customNightBgHex = prefs[Keys.CUSTOM_NIGHT_BG] ?: "#121316",
                customNightTextHex = prefs[Keys.CUSTOM_NIGHT_TEXT] ?: "#D8D4C9",
                nightWarmthPercent = prefs[Keys.NIGHT_WARMTH] ?: 18,
                brightnessPercent = prefs[Keys.BRIGHTNESS] ?: 100,
                fontFamily = prefs[Keys.FONT_FAMILY] ?: "serif",
                fontSizeSp = prefs[Keys.FONT_SIZE] ?: 18f,
                lineHeightMultiplier = prefs[Keys.LINE_HEIGHT] ?: 1.6f,
                marginHorizontalDp = prefs[Keys.MARGIN_DP] ?: 24,
                textAlign = prefs[Keys.TEXT_ALIGN] ?: "justify",
                pageTurnMode = prefs[Keys.PAGE_TURN_MODE] ?: "curl",
                continuousScroll = prefs[Keys.CONTINUOUS_SCROLL] ?: false,
                showNavButtons = prefs[Keys.SHOW_NAV_BUTTONS] ?: true,
                fitMode = prefs[Keys.FIT_MODE] ?: "fit_width",
                zoomScale = prefs[Keys.ZOOM_SCALE] ?: 1.0f,
                showAdBanner = prefs[Keys.SHOW_AD_BANNER] ?: true
            )
            val next = transform(current)
            prefs[Keys.ONBOARDING_SEEN] = next.onboardingSeen
            prefs[Keys.APP_DARK_MODE] = next.appDarkMode
            prefs[Keys.READER_THEME_MODE] = next.readerThemeMode
            prefs[Keys.NIGHT_PRESET] = next.nightPreset
            prefs[Keys.CUSTOM_NIGHT_BG] = next.customNightBgHex
            prefs[Keys.CUSTOM_NIGHT_TEXT] = next.customNightTextHex
            prefs[Keys.NIGHT_WARMTH] = next.nightWarmthPercent
            prefs[Keys.BRIGHTNESS] = next.brightnessPercent
            prefs[Keys.FONT_FAMILY] = next.fontFamily
            prefs[Keys.FONT_SIZE] = next.fontSizeSp
            prefs[Keys.LINE_HEIGHT] = next.lineHeightMultiplier
            prefs[Keys.MARGIN_DP] = next.marginHorizontalDp
            prefs[Keys.TEXT_ALIGN] = next.textAlign
            prefs[Keys.PAGE_TURN_MODE] = next.pageTurnMode
            prefs[Keys.CONTINUOUS_SCROLL] = next.continuousScroll
            prefs[Keys.SHOW_NAV_BUTTONS] = next.showNavButtons
            prefs[Keys.FIT_MODE] = next.fitMode
            prefs[Keys.ZOOM_SCALE] = next.zoomScale
            prefs[Keys.SHOW_AD_BANNER] = next.showAdBanner
        }
    }
}
