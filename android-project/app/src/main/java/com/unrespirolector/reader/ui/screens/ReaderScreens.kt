package com.unrespirolector.reader.ui.screens

import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.unrespirolector.reader.R
import com.unrespirolector.reader.data.files.DiscoveredDocument
import com.unrespirolector.reader.data.local.dao.BookWithPosition
import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import com.unrespirolector.reader.data.local.entity.ReadingGoalEntity
import com.unrespirolector.reader.data.preferences.ReaderPreferences
import com.unrespirolector.reader.domain.stats.ReadingStatsCalculator
import com.unrespirolector.reader.reader.engine.ParsedBookDocument
import com.unrespirolector.reader.reader.engine.ReflowPaginator
import com.unrespirolector.reader.ui.components.BottomAdBannerSlot
import com.unrespirolector.reader.ui.components.PageCurlBookView
import com.unrespirolector.reader.ui.theme.SageAccent
import com.unrespirolector.reader.viewmodel.ReaderViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

enum class AppSection(val label: String) {
    HOME("Inicio"),
    LIBRARY("Biblioteca"),
    STATS("Estadísticas"),
    SETTINGS("Ajustes")
}

@Composable
fun SplashOverlay() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF6F3EB))
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Image(
                painter = painterResource(id = R.drawable.app_logo_zen),
                contentDescription = "Un Respiro Lector",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(168.dp)
                    .clip(RoundedCornerShape(28.dp))
                    .border(1.dp, Color(0xFFE4E1D8), RoundedCornerShape(28.dp))
            )
            Text(
                text = "Un Respiro Lector",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFF252525)
            )
            Text(
                text = "Biblioteca digital y lectura 100% local",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF6B6A64)
            )
            CircularProgressIndicator(
                color = SageAccent,
                modifier = Modifier.size(28.dp),
                strokeWidth = 2.5.dp
            )
        }
    }
}

@Composable
fun TopLeftBrandEmblem(modifier: Modifier = Modifier) {
    Image(
        painter = painterResource(id = R.drawable.app_logo_zen),
        contentDescription = "Emblema Un Respiro Lector",
        contentScale = ContentScale.Crop,
        modifier = modifier
            .size(36.dp)
            .clip(RoundedCornerShape(10.dp))
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp))
    )
}

@Composable
fun MainAppScaffold(
    currentSection: AppSection,
    onSelectSection: (AppSection) -> Unit,
    showAdBanner: Boolean = true,
    onDismissAdBanner: () -> Unit = {},
    content: @Composable (PaddingValues) -> Unit
) {
    Scaffold(
        bottomBar = {
            Column(modifier = Modifier.fillMaxWidth()) {
                BottomAdBannerSlot(
                    visible = showAdBanner,
                    onDismiss = onDismissAdBanner
                )
                NavigationBar {
                    NavigationBarItem(
                        selected = currentSection == AppSection.HOME,
                        onClick = { onSelectSection(AppSection.HOME) },
                        icon = { Icon(Icons.Default.Home, contentDescription = "Inicio") },
                        label = { Text("Inicio") }
                    )
                    NavigationBarItem(
                        selected = currentSection == AppSection.LIBRARY,
                        onClick = { onSelectSection(AppSection.LIBRARY) },
                        icon = { Icon(Icons.Default.Book, contentDescription = "Biblioteca") },
                        label = { Text("Biblioteca") }
                    )
                    NavigationBarItem(
                        selected = currentSection == AppSection.STATS,
                        onClick = { onSelectSection(AppSection.STATS) },
                        icon = { Icon(Icons.Default.BarChart, contentDescription = "Estadísticas") },
                        label = { Text("Estadísticas") }
                    )
                    NavigationBarItem(
                        selected = currentSection == AppSection.SETTINGS,
                        onClick = { onSelectSection(AppSection.SETTINGS) },
                        icon = { Icon(Icons.Default.Settings, contentDescription = "Ajustes") },
                        label = { Text("Ajustes") }
                    )
                }
            }
        },
        content = content
    )
}

@Composable
fun OnboardingDialog(
    onPickFiles: () -> Unit,
    onScanDeviceStorage: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Bienvenido a Un Respiro Lector") },
        text = {
            Text(
                "Importa tus libros digitales (EPUB, PDF, TXT, HTML, FB2) directamente desde tu teléfono. " +
                    "Todo el almacenamiento, la búsqueda de archivos y las estadísticas son 100% locales y sin conexión."
            )
        },
        confirmButton = {
            Button(onClick = onPickFiles) { Text("Agregar libro") }
        },
        dismissButton = {
            Row {
                TextButton(onClick = onScanDeviceStorage) { Text("Buscar en teléfono") }
                TextButton(onClick = onDismiss) { Text("Ahora no") }
            }
        }
    )
}

@Composable
fun StoragePermissionDialog(
    onGrantPermission: () -> Unit,
    onPickFolderSaf: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Permiso para buscar libros") },
        text = {
            Text(
                "Para localizar automáticamente tus archivos EPUB, PDF, TXT, HTML y FB2 en las carpetas del teléfono, " +
                    "necesitamos permiso de lectura en el almacenamiento local. Nunca enviamos tus archivos fuera del dispositivo."
            )
        },
        confirmButton = {
            Button(
                onClick = onGrantPermission,
                colors = ButtonDefaults.buttonColors(containerColor = SageAccent)
            ) {
                Text("Conceder acceso")
            }
        },
        dismissButton = {
            Row {
                TextButton(onClick = onPickFolderSaf) { Text("Elegir carpeta") }
                TextButton(onClick = onDismiss) { Text("Cancelar") }
            }
        }
    )
}

@Composable
fun FolderScanDialog(
    scanState: ReaderViewModel.ScanUiState,
    onCancel: () -> Unit,
    onImportAll: (List<DiscoveredDocument>) -> Unit
) {
    when (scanState) {
        ReaderViewModel.ScanUiState.Idle -> Unit
        is ReaderViewModel.ScanUiState.Scanning -> {
            AlertDialog(
                onDismissRequest = onCancel,
                title = { Text("Buscando libros en el dispositivo...") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                        Text("Carpeta actual: ${scanState.folder}", style = MaterialTheme.typography.bodySmall)
                        Text(
                            "${scanState.scanned} archivos revisados · ${scanState.found} libros compatibles",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                },
                confirmButton = {
                    TextButton(onClick = onCancel) { Text("Cancelar") }
                }
            )
        }
        is ReaderViewModel.ScanUiState.Results -> {
            val importable = remember(scanState.items) {
                scanState.items.filter { !it.isDuplicate && it.format != null }
            }
            AlertDialog(
                onDismissRequest = onCancel,
                title = { Text("Libros encontrados (${scanState.items.size})") },
                text = {
                    if (scanState.items.isEmpty()) {
                        Text("No se encontraron archivos EPUB, PDF, TXT, HTML o FB2 en la ubicación analizada.")
                    } else {
                        LazyColumn(modifier = Modifier.heightIn(max = 280.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(scanState.items) { item ->
                                Column {
                                    Text(item.fileName, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        when {
                                            item.isDuplicate -> "${item.extension} · Ya en biblioteca · ${item.relativePath}"
                                            item.unsupportedReason != null -> item.unsupportedReason
                                            else -> "${item.extension} · ${item.relativePath}"
                                        },
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            }
                        }
                    }
                },
                confirmButton = {
                    Button(
                        enabled = importable.isNotEmpty(),
                        onClick = { onImportAll(importable) }
                    ) {
                        Text("Importar (${importable.size})")
                    }
                },
                dismissButton = {
                    TextButton(onClick = onCancel) { Text("Cerrar") }
                }
            )
        }
    }
}

@Composable
fun HomeScreen(
    books: List<BookWithPosition>,
    dailyStats: List<DailyStatEntity>,
    onOpenBook: (BookWithPosition, Boolean) -> Unit,
    onPickFiles: () -> Unit,
    onPickFolder: () -> Unit,
    onNavigateSettings: () -> Unit,
    onScanDeviceStorage: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val currentBook = books.firstOrNull { it.book.status == "READING" } ?: books.firstOrNull()
    val streak = remember(dailyStats) { ReadingStatsCalculator.calculateStreaks(dailyStats) }
    val todayKey = remember { ReadingStatsCalculator.todayKey() }
    val todayStat = dailyStats.firstOrNull { it.dateKey == todayKey }
    val timeText = remember { SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date()) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    TopLeftBrandEmblem()
                    Text(
                        text = "Un Respiro Lector",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(timeText, style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.width(8.dp))
                    Text("Racha ${streak.currentStreak}d", style = MaterialTheme.typography.labelMedium, color = SageAccent)
                    IconButton(onClick = onNavigateSettings) {
                        Icon(Icons.Default.Settings, contentDescription = "Ajustes")
                    }
                }
            }
            HorizontalDivider()
        }

        // Tarjeta de identidad en pantalla de inicio
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp))
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.app_logo_zen),
                    contentDescription = "Reto lectura consciente",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(86.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp))
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        "Tu espacio de lectura local",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Lectura sin conexión ni nube. Explora archivos compatibles en tu dispositivo o abre tu libro actual.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = onScanDeviceStorage,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Buscar libros", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }
        }

        item {
            Text("Lectura actual", style = MaterialTheme.typography.labelLarge)
            Spacer(Modifier.height(8.dp))
            if (currentBook != null) {
                val pos = currentBook.position
                val page = pos?.currentPage ?: 1
                val total = pos?.totalPages ?: 1
                val pct = pos?.progressPercent ?: 0f
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp))
                        .padding(16.dp)
                ) {
                    Text(currentBook.book.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(currentBook.book.author, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(12.dp))
                    Text("Página $page de $total — ${"%.1f".format(pct)}% leído", style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(progress = { (pct / 100f).coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { onOpenBook(currentBook, false) },
                            colors = ButtonDefaults.buttonColors(containerColor = SageAccent)
                        ) {
                            Text(if (page > 1) "Continuar leyendo" else "Comenzar")
                        }
                        if (page > 1) {
                            OutlinedButton(onClick = { onOpenBook(currentBook, true) }) {
                                Text("Desde el principio")
                            }
                        }
                    }
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surface)
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Sin libros importados todavía", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = onPickFiles) {
                            Icon(Icons.Default.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Agregar libro")
                        }
                        OutlinedButton(onClick = onPickFolder) {
                            Icon(Icons.Default.FolderOpen, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Elegir carpeta")
                        }
                    }
                }
            }
        }

        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .padding(16.dp)
            ) {
                Text("Resumen de hoy", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Tiempo hoy: ${(todayStat?.secondsRead ?: 0L) / 60} min")
                    Text("Páginas hoy: ${todayStat?.pagesRead ?: 0}")
                    Text("Terminados: ${books.count { it.book.status == "FINISHED" }}")
                }
            }
        }

        if (books.size > 1) {
            item {
                Text("Biblioteca reciente", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(books.take(8)) { item ->
                        Column(
                            modifier = Modifier
                                .width(120.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(MaterialTheme.colorScheme.surface)
                                .clickable { onOpenBook(item, false) }
                                .padding(10.dp)
                        ) {
                            Text(item.book.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                            Text(item.book.author, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall)
                            Spacer(Modifier.height(6.dp))
                            LinearProgressIndicator(progress = { ((item.position?.progressPercent ?: 0f) / 100f).coerceIn(0f, 1f) })
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun LibraryScreen(
    books: List<BookWithPosition>,
    onOpenBook: (BookWithPosition) -> Unit,
    onPickFiles: () -> Unit,
    onPickFolder: () -> Unit,
    onToggleFavorite: (BookWithPosition) -> Unit,
    onDeleteBook: (String) -> Unit,
    onScanDeviceStorage: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(books, query) {
        if (query.isBlank()) books
        else books.filter {
            it.book.title.contains(query, ignoreCase = true) ||
                it.book.author.contains(query, ignoreCase = true)
        }
    }

    Column(modifier = modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f)
            ) {
                TopLeftBrandEmblem()
                Text(
                    "Biblioteca (${books.size})",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    onClick = onScanDeviceStorage,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text("Buscar")
                }
                OutlinedButton(
                    onClick = onPickFolder,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text("Carpeta")
                }
                Button(
                    onClick = onPickFiles,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text("Agregar")
                }
            }
        }
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Buscar por título o autor") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(filtered, key = { it.book.id }) { item ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.surface)
                        .clickable { onOpenBook(item) }
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(item.book.title, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${item.book.author} · ${item.book.format} · ${"%.1f".format(item.position?.progressPercent ?: 0f)}%",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    Row {
                        TextButton(onClick = { onToggleFavorite(item) }) {
                            Text(if (item.book.isFavorite) "Fav ★" else "Fav ☆")
                        }
                        TextButton(onClick = { onDeleteBook(item.book.id) }) {
                            Text("Quitar")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun StatsScreen(
    books: List<BookWithPosition>,
    dailyStats: List<DailyStatEntity>,
    goals: ReadingGoalEntity,
    modifier: Modifier = Modifier
) {
    val totalSeconds = dailyStats.sumOf { it.secondsRead }
    val totalPages = dailyStats.sumOf { it.pagesRead }
    val streak = remember(dailyStats) { ReadingStatsCalculator.calculateStreaks(dailyStats) }
    val finished = books.count { it.book.status == "FINISHED" }

    LazyColumn(
        modifier = modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TopLeftBrandEmblem()
                Text("Estadísticas reales", style = MaterialTheme.typography.titleLarge)
            }
        }
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Tiempo total acumulado: ${totalSeconds / 60} min")
                Text("Páginas totales leídas: $totalPages")
                Text("Racha actual: ${streak.currentStreak} días · Máxima: ${streak.maxStreak} días")
                Text("Libros terminados: $finished de ${books.size}")
                Text("Meta diaria: ${goals.dailyMinutesGoal} min / ${goals.dailyPagesGoal} páginas")
            }
        }
    }
}

@Composable
fun SettingsScreen(
    preferences: ReaderPreferences,
    goals: ReadingGoalEntity,
    onUpdatePreferences: ((ReaderPreferences) -> ReaderPreferences) -> Unit,
    onUpdateGoals: (ReadingGoalEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        modifier = modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TopLeftBrandEmblem()
                Text("Ajustes y privacidad", style = MaterialTheme.typography.titleLarge)
            }
        }
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Modo nocturno de la aplicación")
                Switch(
                    checked = preferences.appDarkMode,
                    onCheckedChange = { checked -> onUpdatePreferences { it.copy(appDarkMode = checked) } }
                )
            }
        }
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Espacio inferior de publicidad o anuncios")
                Switch(
                    checked = preferences.showAdBanner,
                    onCheckedChange = { checked -> onUpdatePreferences { it.copy(showAdBanner = checked) } }
                )
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Meta diaria de lectura: ${goals.dailyMinutesGoal} min")
                Slider(
                    value = goals.dailyMinutesGoal.toFloat(),
                    onValueChange = { onUpdateGoals(goals.copy(dailyMinutesGoal = it.toInt())) },
                    valueRange = 5f..180f
                )
            }
        }
        item {
            Text(
                "Privacidad: Un Respiro Lector procesa todos los libros y estadísticas localmente en tu dispositivo. " +
                    "No envía información a servidores externos ni sincroniza en la nube.",
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReaderScreen(
    bookItem: BookWithPosition,
    document: ParsedBookDocument?,
    errorMessage: String?,
    preferences: ReaderPreferences,
    startFromBeginning: Boolean,
    onUpdatePreferences: ((ReaderPreferences) -> ReaderPreferences) -> Unit,
    onPersistPulse: (
        sessionId: String,
        sessionStartedAt: Long,
        currentPage: Int,
        totalPages: Int,
        anchorOffset: Int,
        chapterTitle: String,
        markFinished: Boolean,
        deltaSeconds: Long,
        deltaUniquePages: Int
    ) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val sessionId = remember { UUID.randomUUID().toString() }
    val sessionStart = remember { System.currentTimeMillis() }
    var stageWidthPx by remember { mutableIntStateOf(900) }
    var stageHeightPx by remember { mutableIntStateOf(1400) }
    val density = LocalDensity.current

    val activeFitMode = preferences.fitMode.ifBlank { "fit_width" }
    val activeZoomScale = preferences.zoomScale.coerceIn(0.75f, 2.4f)
    val effectiveFontSizeSp = if (activeFitMode == "custom") {
        (preferences.fontSizeSp * activeZoomScale).coerceIn(12f, 40f)
    } else {
        preferences.fontSizeSp
    }
    val effectiveMarginDp = if (activeFitMode == "fit_width") {
        minOf(preferences.marginHorizontalDp, 12)
    } else {
        preferences.marginHorizontalDp
    }

    val pages = remember(
        document,
        stageWidthPx,
        stageHeightPx,
        effectiveFontSizeSp,
        effectiveMarginDp,
        preferences.lineHeightMultiplier
    ) {
        if (document == null || document.isFixedLayout) emptyList()
        else with(density) {
            ReflowPaginator.paginate(
                document = document,
                availableWidthPx = (stageWidthPx - (effectiveMarginDp.dp.toPx() * 2)).toInt(),
                availableHeightPx = (stageHeightPx - 48.dp.toPx()).toInt(),
                textSizePx = effectiveFontSizeSp.sp.toPx(),
                lineSpacingMultiplier = preferences.lineHeightMultiplier
            )
        }
    }

    val totalPages = if (document?.isFixedLayout == true) document.pdfPageCount.coerceAtLeast(1)
    else pages.size.coerceAtLeast(1)

    var currentPage by remember { mutableIntStateOf(1) }
    var positionInitialized by remember(bookItem.book.id, startFromBeginning) { mutableStateOf(false) }

    LaunchedEffect(document, pages.size) {
        if (document != null && !positionInitialized) {
            currentPage = if (startFromBeginning) {
                1
            } else {
                val savedOffset = bookItem.position?.anchorOffset ?: 0
                if (!document.isFixedLayout && savedOffset > 0 && pages.isNotEmpty()) {
                    ReflowPaginator.findPageForOffset(pages, savedOffset)
                } else {
                    (bookItem.position?.currentPage ?: 1).coerceIn(1, totalPages)
                }
            }
            positionInitialized = true
        }
    }

    var showChrome by remember { mutableStateOf(true) }
    var showAppearanceSheet by remember { mutableStateOf(false) }
    var elapsedSeconds by remember { mutableLongStateOf(0L) }
    val seenPages = remember { mutableSetOf<Int>() }
    var pdfBitmap by remember { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(currentPage) {
        seenPages.add(currentPage)
    }

    LaunchedEffect(document) {
        if (document != null) {
            while (true) {
                delay(1000L)
                elapsedSeconds += 1L
            }
        }
    }

    LaunchedEffect(document, currentPage, stageWidthPx, stageHeightPx, activeFitMode, activeZoomScale) {
        if (document?.isFixedLayout == true && stageWidthPx > 0 && stageHeightPx > 0) {
            pdfBitmap = withContext(Dispatchers.IO) {
                runCatching {
                    val uri = Uri.parse(bookItem.book.documentUri)
                    context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
                        PdfRenderer(pfd).use { renderer ->
                            val idx = (currentPage - 1).coerceIn(0, renderer.pageCount - 1)
                            renderer.openPage(idx).use { page ->
                                val fitWidthScale = (stageWidthPx - 16).coerceAtLeast(100).toFloat() / page.width.toFloat()
                                val fitPageScale = minOf(
                                    fitWidthScale,
                                    (stageHeightPx - 16).coerceAtLeast(100).toFloat() / page.height.toFloat()
                                )
                                val scale = when (activeFitMode) {
                                    "fit_page" -> fitPageScale
                                    "custom" -> fitWidthScale * activeZoomScale
                                    else -> fitWidthScale
                                }.coerceIn(0.4f, 2.8f)

                                val bmp = Bitmap.createBitmap(
                                    (page.width * scale).toInt().coerceAtLeast(1),
                                    (page.height * scale).toInt().coerceAtLeast(1),
                                    Bitmap.Config.ARGB_8888
                                )
                                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                bmp
                            }
                        }
                    }
                }.getOrNull()
            }
        }
    }

    val adjustZoom: (Float) -> Unit = { delta ->
        val next = (activeZoomScale + delta).coerceIn(0.75f, 2.4f)
        onUpdatePreferences { it.copy(fitMode = "custom", zoomScale = (next * 20f).roundToInt() / 20f) }
    }

    val bgColor = when (preferences.readerThemeMode) {
        "sepia" -> Color(0xFFEFE3C8)
        "night" -> when (preferences.nightPreset) {
            "amoled" -> Color(0xFF000000)
            "amber" -> Color(0xFF19140E)
            "slate" -> Color(0xFF151921)
            else -> Color(0xFF1C1C1A)
        }
        else -> Color(0xFFF6F3EB)
    }

    val textColor = when (preferences.readerThemeMode) {
        "sepia" -> Color(0xFF3A2C1D)
        "night" -> Color(0xFFE2DFD5)
        else -> Color(0xFF252525)
    }

    if (showAppearanceSheet) {
        AlertDialog(
            onDismissRequest = { showAppearanceSheet = false },
            title = { Text("Lectura, zoom y modo nocturno") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        "Zoom y ajuste a pantalla (${
                            when (activeFitMode) {
                                "fit_width" -> "Ajustado al ancho"
                                "fit_page" -> "Página completa"
                                else -> "${(activeZoomScale * 100).roundToInt()}%"
                            }
                        })",
                        style = MaterialTheme.typography.labelLarge
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "fit_width" to "Ancho",
                            "fit_page" to "Página",
                            "custom" to "Manual"
                        ).forEach { (id, label) ->
                            OutlinedButton(
                                onClick = {
                                    onUpdatePreferences {
                                        it.copy(
                                            fitMode = id,
                                            zoomScale = if (id == "custom") activeZoomScale else 1.0f
                                        )
                                    }
                                },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                            ) {
                                Text(label)
                            }
                        }
                    }
                    Slider(
                        value = activeZoomScale,
                        onValueChange = { z ->
                            onUpdatePreferences { it.copy(fitMode = "custom", zoomScale = z) }
                        },
                        valueRange = 0.75f..2.4f
                    )
                    HorizontalDivider()
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("light" to "Papel", "sepia" to "Sepia", "night" to "Noche").forEach { (id, label) ->
                            OutlinedButton(onClick = { onUpdatePreferences { it.copy(readerThemeMode = id) } }) {
                                Text(label)
                            }
                        }
                    }
                    Text("Tamaño de letra base: ${preferences.fontSizeSp.toInt()} sp")
                    Slider(
                        value = preferences.fontSizeSp,
                        onValueChange = { v -> onUpdatePreferences { it.copy(fontSizeSp = v) } },
                        valueRange = 14f..28f
                    )
                    Text("Paso de página")
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("curl" to "3D", "slide" to "Suave", "none" to "Directo").forEach { (id, label) ->
                            OutlinedButton(onClick = { onUpdatePreferences { it.copy(pageTurnMode = id) } }) {
                                Text(label)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showAppearanceSheet = false }) { Text("Listo") }
            }
        )
    }

    Scaffold(
        containerColor = bgColor,
        topBar = {
            if (showChrome) {
                TopAppBar(
                    title = { Text(bookItem.book.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    navigationIcon = {
                        IconButton(onClick = {
                            val pageObj = pages.getOrNull(currentPage - 1)
                            onPersistPulse(
                                sessionId, sessionStart, currentPage, totalPages,
                                pageObj?.startOffset ?: currentPage,
                                pageObj?.chapterTitle ?: bookItem.book.title,
                                currentPage >= totalPages,
                                elapsedSeconds,
                                (seenPages.size - 1).coerceAtLeast(0)
                            )
                            onBack()
                        }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver")
                        }
                    },
                    actions = {
                        IconButton(onClick = { adjustZoom(-0.15f) }) {
                            Icon(Icons.Default.ZoomOut, contentDescription = "Alejar zoom")
                        }
                        TextButton(
                            onClick = {
                                val nextMode = if (activeFitMode == "fit_width") "fit_page" else "fit_width"
                                onUpdatePreferences { it.copy(fitMode = nextMode, zoomScale = 1.0f) }
                            },
                            contentPadding = PaddingValues(horizontal = 6.dp)
                        ) {
                            Text(
                                when (activeFitMode) {
                                    "custom" -> "${(activeZoomScale * 100).roundToInt()}%"
                                    "fit_page" -> "Pág."
                                    else -> "Ancho"
                                },
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                        IconButton(onClick = { adjustZoom(0.15f) }) {
                            Icon(Icons.Default.ZoomIn, contentDescription = "Acercar zoom")
                        }
                        IconButton(onClick = {
                            onUpdatePreferences {
                                it.copy(readerThemeMode = if (it.readerThemeMode == "night") "light" else "night")
                            }
                        }) {
                            Icon(Icons.Default.DarkMode, contentDescription = "Modo nocturno")
                        }
                        IconButton(onClick = { showAppearanceSheet = true }) {
                            Icon(Icons.Default.Tune, contentDescription = "Tipografía y ajuste")
                        }
                    }
                )
            }
        },
        bottomBar = {
            val pct = ReadingStatsCalculator.calculateProgressPercent(currentPage, totalPages)
            Column(modifier = Modifier.fillMaxWidth().background(bgColor).padding(horizontal = 16.dp, vertical = 10.dp)) {
                Text("Página $currentPage de $totalPages — ${"%.1f".format(pct)}% leído", color = textColor, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(4.dp))
                LinearProgressIndicator(progress = { pct / 100f }, modifier = Modifier.fillMaxWidth())
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .onSizeChanged {
                    stageWidthPx = it.width
                    stageHeightPx = it.height
                }
        ) {
            when {
                errorMessage != null -> Text(errorMessage, color = textColor, modifier = Modifier.align(Alignment.Center).padding(24.dp))
                document == null -> CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
                else -> PageCurlBookView(
                    currentPage = currentPage,
                    totalPages = totalPages,
                    pageTurnMode = preferences.pageTurnMode,
                    backgroundColor = bgColor,
                    onNextPage = {
                        if (currentPage < totalPages) {
                            currentPage += 1
                        }
                    },
                    onPrevPage = {
                        if (currentPage > 1) {
                            currentPage -= 1
                        }
                    },
                    onToggleChrome = { showChrome = !showChrome },
                    onPinchZoom = { factor ->
                        val next = (activeZoomScale * factor).coerceIn(0.75f, 2.4f)
                        onUpdatePreferences { it.copy(fitMode = "custom", zoomScale = next) }
                    }
                ) {
                    if (document.isFixedLayout) {
                        val bmp = pdfBitmap
                        if (bmp != null) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .verticalScroll(rememberScrollState())
                                    .horizontalScroll(rememberScrollState())
                                    .padding(4.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                val bmpWidthDp = with(density) { bmp.width.toDp() }
                                val bmpHeightDp = with(density) { bmp.height.toDp() }
                                Image(
                                    bitmap = bmp.asImageBitmap(),
                                    contentDescription = "Página $currentPage de PDF",
                                    contentScale = ContentScale.Fit,
                                    modifier = Modifier.size(width = bmpWidthDp, height = bmpHeightDp)
                                )
                            }
                        } else {
                            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator()
                            }
                        }
                    } else {
                        val pageContentText = pages.getOrNull(currentPage - 1)?.text ?: ""
                        Text(
                            text = pageContentText,
                            color = textColor,
                            fontSize = effectiveFontSizeSp.sp,
                            lineHeight = (effectiveFontSizeSp * preferences.lineHeightMultiplier).sp,
                            fontFamily = if (preferences.fontFamily == "serif") FontFamily.Serif else FontFamily.SansSerif,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(horizontal = effectiveMarginDp.dp, vertical = 20.dp)
                        )
                    }
                }
            }
        }
    }
}
