package com.mandala.net.ui.phone

import android.graphics.BitmapFactory
import android.net.Uri
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mandala.net.ui.theme.LocalStatus
import kotlin.math.absoluteValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val photos = LruCache<String, ImageBitmap>(120)

/** Foto kontak, atau inisial dengan warna tetap per nama. */
@Composable
fun Avatar(
    name: String,
    initials: String,
    photo: Uri?,
    size: Dp = 46.dp,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val image by
        produceState(photo?.let { photos[it.toString()] }, photo) {
            if (photo != null && value == null)
                value =
                    withContext(Dispatchers.IO) {
                        runCatching {
                            context.contentResolver
                                .openInputStream(photo)
                                ?.use(BitmapFactory::decodeStream)
                                ?.asImageBitmap()
                        }
                            .getOrNull()
                            ?.also { photos.put(photo.toString(), it) }
                    }
        }
    val series = LocalStatus.current.series
    val color = series[(name.hashCode().absoluteValue) % series.size]
    Box(
        modifier.size(size).clip(CircleShape).background(color.copy(alpha = 0.18f)),
        contentAlignment = Alignment.Center,
    ) {
        val shown = image
        when {
            shown != null ->
                Image(shown, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            initials.isNotBlank() ->
                Text(
                    initials,
                    color = color,
                    fontWeight = FontWeight.Bold,
                    fontSize = (size.value * 0.36f).sp,
                    style = MaterialTheme.typography.titleMedium,
                )
            else -> Icon(Icons.Rounded.Person, null, Modifier.size(size * 0.5f), tint = color)
        }
    }
}
