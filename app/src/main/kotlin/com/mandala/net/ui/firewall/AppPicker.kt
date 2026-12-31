package com.mandala.net.ui.firewall

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Android
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.net.data.AppEntry
import com.mandala.net.graph
import com.mandala.net.ui.components.LoadingState
import com.mandala.net.ui.components.SearchField

@Composable
fun AppIcon(packageName: String, size: Dp = 40.dp) {
    val bitmap by
        produceState<android.graphics.Bitmap?>(null, packageName) {
            value = graph.apps.icon(packageName)
        }
    Box(
        Modifier.size(size)
            .clip(MaterialTheme.shapes.small)
            .background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center,
    ) {
        val b = bitmap
        if (b != null) Image(b.asImageBitmap(), null, Modifier.fillMaxSize())
        else
            Icon(
                Icons.Rounded.Android,
                null,
                Modifier.size(size * 0.55f),
                tint = MaterialTheme.colorScheme.outline,
            )
    }
}

/** Memilih beberapa aplikasi. Yang sudah dipilih tampil paling atas saat lembar dibuka. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppPicker(
    title: String,
    selected: Set<String>,
    onChange: (Set<String>) -> Unit,
    onDismiss: () -> Unit,
) {
    val apps by graph.apps.all.collectAsStateWithLifecycle()
    var query by remember { mutableStateOf("") }
    val first = remember { selected }
    ModalBottomSheet(
        onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    ) {
        Column(Modifier.padding(horizontal = 20.dp).heightIn(min = 420.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            SearchField(query, { query = it }, "Cari aplikasi", Modifier.padding(vertical = 12.dp))
            val list: List<AppEntry> =
                apps
                    .orEmpty()
                    .filter { !it.system || it.packageName in first }
                    .filter { query.isBlank() || it.label.contains(query, true) }
                    .sortedByDescending { it.packageName in first }
            if (apps == null) LoadingState("Memuat aplikasi")
            LazyColumn {
                items(list, key = { it.packageName }) { app ->
                    val on = app.packageName in selected
                    val flip = {
                        onChange(if (on) selected - app.packageName else selected + app.packageName)
                    }
                    AppRow(app, flip) { Checkbox(on, { flip() }) }
                }
            }
        }
    }
}
