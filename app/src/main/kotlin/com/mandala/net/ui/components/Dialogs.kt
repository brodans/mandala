package com.mandala.net.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

@Composable
fun ConfirmDialog(
    title: String,
    detail: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    danger: Boolean = false,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Text(detail, style = MaterialTheme.typography.bodyMedium) },
        confirmButton = {
            TextButton(
                {
                    onDismiss()
                    onConfirm()
                },
                colors =
                    ButtonDefaults.textButtonColors(
                        contentColor =
                            if (danger) MaterialTheme.colorScheme.error
                            else MaterialTheme.colorScheme.primary
                    ),
            ) {
                Text(confirm)
            }
        },
        dismissButton = { TextButton(onDismiss) { Text("Batal") } },
    )
}

/** Meminta satu baris teks. [check] mengembalikan pesan kesalahan atau null bila sah. */
@Composable
fun InputDialog(
    title: String,
    label: String,
    confirm: String,
    onConfirm: (String) -> Unit,
    onDismiss: () -> Unit,
    initial: String = "",
    keyboard: KeyboardType = KeyboardType.Text,
    detail: String? = null,
    check: (String) -> String? = { if (it.isBlank()) "Tidak boleh kosong" else null },
) {
    var value by remember { mutableStateOf(initial) }
    var touched by remember { mutableStateOf(false) }
    val error = check(value)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (detail != null) Text(detail, style = MaterialTheme.typography.bodyMedium)
                OutlinedTextField(
                    value,
                    {
                        value = it
                        touched = true
                    },
                    Modifier.fillMaxWidth(),
                    label = { Text(label) },
                    singleLine = true,
                    isError = touched && error != null,
                    supportingText = { if (touched && error != null) Text(error) },
                    keyboardOptions = KeyboardOptions(keyboardType = keyboard),
                    shape = MaterialTheme.shapes.medium,
                )
            }
        },
        confirmButton = {
            TextButton({
                if (error == null) {
                    onDismiss()
                    onConfirm(value.trim())
                } else touched = true
            }) {
                Text(confirm)
            }
        },
        dismissButton = { TextButton(onDismiss) { Text("Batal") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(title: String, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            Modifier.fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            content()
        }
    }
}
