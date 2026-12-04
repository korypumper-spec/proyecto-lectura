package com.unrespirolector.reader.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import kotlinx.coroutines.launch
import kotlin.math.abs

/**
 * Componente que emula el paso de hoja físico mediante:
 * - Curvatura 3D (rotationY + cameraDistance)
 * - Sombra dinámica proyectada en el borde de la página
 * - Arrastre horizontal interactivo, zonas táctiles izquierda/centro/derecha y pellizco para zoom
 */
@Composable
fun PageCurlBookView(
    currentPage: Int,
    totalPages: Int,
    pageTurnMode: String, // "curl", "slide", "none"
    backgroundColor: Color,
    onNextPage: () -> Unit,
    onPrevPage: () -> Unit,
    onToggleChrome: () -> Unit,
    onPinchZoom: (Float) -> Unit = {},
    modifier: Modifier = Modifier,
    pageContent: @Composable () -> Unit
) {
    val scope = rememberCoroutineScope()
    var widthPx by remember { mutableFloatStateOf(1080f) }
    val dragOffset = remember { Animatable(0f) }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(backgroundColor)
            .onSizeChanged { size ->
                widthPx = size.width.toFloat().coerceAtLeast(1f)
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val pressed = event.changes.filter { it.pressed }
                        if (pressed.size >= 2) {
                            val zoom = event.calculateZoom()
                            if (abs(zoom - 1f) > 0.015f) {
                                onPinchZoom(zoom)
                            }
                            event.changes.forEach { it.consume() }
                        }
                        if (pressed.isEmpty()) break
                    }
                }
            }
            .pointerInput(currentPage, totalPages) {
                detectTapGestures { offset ->
                    val ratio = offset.x / widthPx
                    when {
                        ratio > 0.74f && currentPage < totalPages -> onNextPage()
                        ratio < 0.26f && currentPage > 1 -> onPrevPage()
                        else -> onToggleChrome()
                    }
                }
            }
            .pointerInput(currentPage, totalPages, pageTurnMode) {
                detectHorizontalDragGestures(
                    onHorizontalDrag = { change, delta ->
                        if (change.isConsumed) return@detectHorizontalDragGestures
                        change.consume()
                        scope.launch {
                            val target = (dragOffset.value + delta).coerceIn(-widthPx * 0.75f, widthPx * 0.75f)
                            dragOffset.snapTo(target)
                        }
                    },
                    onDragEnd = {
                        scope.launch {
                            val threshold = widthPx * 0.18f
                            when {
                                dragOffset.value < -threshold && currentPage < totalPages -> {
                                    if (pageTurnMode != "none") {
                                        dragOffset.animateTo(-widthPx * 0.8f, tween(180))
                                    }
                                    dragOffset.snapTo(0f)
                                    onNextPage()
                                }
                                dragOffset.value > threshold && currentPage > 1 -> {
                                    if (pageTurnMode != "none") {
                                        dragOffset.animateTo(widthPx * 0.8f, tween(180))
                                    }
                                    dragOffset.snapTo(0f)
                                    onPrevPage()
                                }
                                else -> dragOffset.animateTo(0f, tween(200))
                            }
                        }
                    },
                    onDragCancel = {
                        scope.launch { dragOffset.animateTo(0f, tween(180)) }
                    }
                )
            }
    ) {
        val ratio = (dragOffset.value / widthPx).coerceIn(-1f, 1f)

        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    cameraDistance = 14f * density
                    when (pageTurnMode) {
                        "curl" -> {
                            transformOrigin = if (ratio <= 0f) {
                                TransformOrigin(0f, 0.5f)
                            } else {
                                TransformOrigin(1f, 0.5f)
                            }
                            rotationY = ratio * 38f
                            translationX = dragOffset.value * 0.22f
                        }
                        "slide" -> {
                            translationX = dragOffset.value * 0.7f
                        }
                    }
                }
        ) {
            pageContent()
        }

        // Sombra suave de curvatura en el borde de la hoja
        if (pageTurnMode == "curl" && abs(dragOffset.value) > 8f) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val shadowAlpha = (abs(ratio) * 0.35f).coerceIn(0f, 0.35f)
                val edgeWidth = 96f
                if (ratio < 0f) {
                    drawRect(
                        brush = Brush.horizontalGradient(
                            colors = listOf(Color.Transparent, Color.Black.copy(alpha = shadowAlpha)),
                            startX = size.width - edgeWidth,
                            endX = size.width
                        )
                    )
                } else {
                    drawRect(
                        brush = Brush.horizontalGradient(
                            colors = listOf(Color.Black.copy(alpha = shadowAlpha), Color.Transparent),
                            startX = 0f,
                            endX = edgeWidth
                        )
                    )
                }
            }
        }
    }
}
