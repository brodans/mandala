package com.mandala.net.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mandala.net.R

/** Warna yang diambil dari logo Mandala. */
object Brand {
    val Ink = Color(0xFF080B14)
    val InkSoft = Color(0xFF101626)
    val Mint = Color(0xFF2EF2C9)
    val Sky = Color(0xFF22B8FF)
    val Violet = Color(0xFF8B5CF6)

    /** Gradasi logo, dari kiri atas ke kanan bawah. */
    val sweep = Brush.linearGradient(listOf(Mint, Sky, Violet))
    val colors = listOf(Mint, Sky, Violet)
}

private val Light =
    lightColorScheme(
        primary = Color(0xFF0068A8),
        onPrimary = Color.White,
        primaryContainer = Color(0xFFD3EAFB),
        onPrimaryContainer = Color(0xFF002A47),
        secondary = Color(0xFF6B46D6),
        onSecondary = Color.White,
        secondaryContainer = Color(0xFFE9E1FD),
        onSecondaryContainer = Color(0xFF2A1266),
        tertiary = Color(0xFF00705A),
        onTertiary = Color.White,
        tertiaryContainer = Color(0xFFCDF5EA),
        onTertiaryContainer = Color(0xFF00382C),
        background = Color(0xFFF4F7FB),
        onBackground = Color(0xFF0F1626),
        surface = Color.White,
        onSurface = Color(0xFF0F1626),
        surfaceVariant = Color(0xFFE9EEF5),
        onSurfaceVariant = Color(0xFF515D73),
        surfaceContainerLowest = Color.White,
        surfaceContainerLow = Color(0xFFF8FAFD),
        surfaceContainer = Color(0xFFF0F4F9),
        surfaceContainerHigh = Color(0xFFE9EEF5),
        surfaceContainerHighest = Color(0xFFE1E8F1),
        outline = Color(0xFF8D99AE),
        outlineVariant = Color(0xFFDDE4EE),
        error = Color(0xFFB3261E),
        onError = Color.White,
        errorContainer = Color(0xFFFCE4E1),
        onErrorContainer = Color(0xFF6B120D),
    )

private val Dark =
    darkColorScheme(
        primary = Color(0xFF6CCBFF),
        onPrimary = Color(0xFF00324F),
        primaryContainer = Color(0xFF0B3C5C),
        onPrimaryContainer = Color(0xFFD3EAFB),
        secondary = Color(0xFFBBA4FF),
        onSecondary = Color(0xFF2A1266),
        secondaryContainer = Color(0xFF36246E),
        onSecondaryContainer = Color(0xFFE9E1FD),
        tertiary = Color(0xFF52E3C2),
        onTertiary = Color(0xFF00382C),
        tertiaryContainer = Color(0xFF0C443A),
        onTertiaryContainer = Color(0xFFCDF5EA),
        background = Brand.Ink,
        onBackground = Color(0xFFE7ECF6),
        surface = Color(0xFF10172A),
        onSurface = Color(0xFFE7ECF6),
        surfaceVariant = Color(0xFF1B2439),
        onSurfaceVariant = Color(0xFFA2AEC6),
        surfaceContainerLowest = Color(0xFF0A0F1C),
        surfaceContainerLow = Color(0xFF10172A),
        surfaceContainer = Color(0xFF141C31),
        surfaceContainerHigh = Color(0xFF1A2339),
        surfaceContainerHighest = Color(0xFF222D47),
        outline = Color(0xFF6A7792),
        outlineVariant = Color(0xFF243049),
        error = Color(0xFFFFB4AB),
        onError = Color(0xFF690005),
        errorContainer = Color(0xFF5C1A16),
        onErrorContainer = Color(0xFFFFDAD6),
    )

/** Warna makna yang tidak dimiliki Material. */
@Immutable
data class StatusColors(
    val success: Color,
    val successBg: Color,
    val warning: Color,
    val warningBg: Color,
    val info: Color,
    val infoBg: Color,
    val series: List<Color>,
)

private val LightStatus =
    StatusColors(
        success = Color(0xFF0B6B4B),
        successBg = Color(0xFFD9F5E9),
        warning = Color(0xFF8A5200),
        warningBg = Color(0xFFFEEFD3),
        info = Color(0xFF0A5A94),
        infoBg = Color(0xFFDDEFFC),
        series =
            listOf(
                Color(0xFF0077C2),
                Color(0xFFC2570C),
                Color(0xFF00876C),
                Color(0xFF7C4DDB),
                Color(0xFFBE3A6B),
                Color(0xFF6B7A00),
                Color(0xFF8A5A3C),
                Color(0xFF4A6FA5),
            ),
    )

private val DarkStatus =
    StatusColors(
        success = Color(0xFF6FE3B5),
        successBg = Color(0xFF0E3B2C),
        warning = Color(0xFFF7C878),
        warningBg = Color(0xFF43300C),
        info = Color(0xFF9AD6FF),
        infoBg = Color(0xFF10344F),
        series =
            listOf(
                Color(0xFF3DA9F5),
                Color(0xFFF08A3C),
                Color(0xFF2BC4A0),
                Color(0xFFA685FF),
                Color(0xFFEC6A98),
                Color(0xFFB9C93B),
                Color(0xFFC79475),
                Color(0xFF8FB0E0),
            ),
    )

val LocalStatus = staticCompositionLocalOf { LightStatus }
val LocalDark = staticCompositionLocalOf { false }

@OptIn(ExperimentalTextApi::class)
private val Jakarta =
    FontFamily(
        listOf(400, 500, 600, 700, 800).map {
            Font(
                R.font.plus_jakarta_sans,
                FontWeight(it),
                variationSettings = FontVariation.Settings(FontVariation.weight(it)),
            )
        }
    )

private fun style(size: Int, line: Int, weight: FontWeight, track: Double = 0.0) =
    TextStyle(
        fontFamily = Jakarta,
        fontSize = size.sp,
        lineHeight = line.sp,
        fontWeight = weight,
        letterSpacing = track.sp,
    )

private val Type =
    Typography(
        displayLarge = style(52, 60, FontWeight.Bold, -1.0),
        displayMedium = style(44, 52, FontWeight.Bold, -0.8),
        displaySmall = style(36, 44, FontWeight.Bold, -0.5),
        headlineLarge = style(30, 38, FontWeight.Bold, -0.4),
        headlineMedium = style(26, 34, FontWeight.Bold, -0.3),
        headlineSmall = style(22, 30, FontWeight.Bold, -0.2),
        titleLarge = style(19, 26, FontWeight.Bold),
        titleMedium = style(16, 22, FontWeight.SemiBold),
        titleSmall = style(14, 20, FontWeight.SemiBold),
        bodyLarge = style(16, 24, FontWeight.Normal),
        bodyMedium = style(14, 21, FontWeight.Normal),
        bodySmall = style(12, 18, FontWeight.Normal),
        labelLarge = style(14, 20, FontWeight.SemiBold),
        labelMedium = style(12, 16, FontWeight.SemiBold),
        labelSmall = style(11, 15, FontWeight.Medium),
    )

/** Angka yang berubah cepat memakai lebar digit tetap supaya tidak bergoyang. */
val TextStyle.tabular: TextStyle
    get() = copy(fontFeatureSettings = "tnum")

enum class ThemeChoice(val label: String) {
    SYSTEM("Ikuti HP"),
    LIGHT("Terang"),
    DARK("Gelap"),
}

@Composable
fun ThemeChoice.isDark(): Boolean =
    when (this) {
        ThemeChoice.SYSTEM -> isSystemInDarkTheme()
        ThemeChoice.LIGHT -> false
        ThemeChoice.DARK -> true
    }

@Composable
fun MandalaTheme(dark: Boolean, content: @Composable () -> Unit) {
    CompositionLocalProvider(
        LocalStatus provides if (dark) DarkStatus else LightStatus,
        LocalDark provides dark,
    ) {
        MaterialTheme(
            colorScheme = if (dark) Dark else Light,
            typography = Type,
            shapes =
                Shapes(
                    extraSmall = RoundedCornerShape(8.dp),
                    small = RoundedCornerShape(12.dp),
                    medium = RoundedCornerShape(16.dp),
                    large = RoundedCornerShape(20.dp),
                    extraLarge = RoundedCornerShape(28.dp),
                ),
            content = content,
        )
    }
}
