package com.unrespirolector.reader.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val WarmPaper = Color(0xFFF6F3EB)
val WarmSurface = Color(0xFFEFECE3)
val SoftBlack = Color(0xFF252525)
val MediumGray = Color(0xFF8A8A8A)
val LightBorder = Color(0xFFE4E1D8)
val SageAccent = Color(0xFF5C6B55)

val DarkPaper = Color(0xFF151514)
val DarkSurface = Color(0xFF1E1E1C)
val DarkInk = Color(0xFFECE9E0)
val DarkSage = Color(0xFF7D9174)

private val LightColors = lightColorScheme(
    primary = SageAccent,
    onPrimary = Color.White,
    background = WarmPaper,
    onBackground = SoftBlack,
    surface = WarmSurface,
    onSurface = SoftBlack,
    outline = LightBorder
)

private val DarkColors = darkColorScheme(
    primary = DarkSage,
    onPrimary = Color(0xFF10130E),
    background = DarkPaper,
    onBackground = DarkInk,
    surface = DarkSurface,
    onSurface = DarkInk,
    outline = Color(0xFF2C2C29)
)

@Composable
fun UnRespiroLectorTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
