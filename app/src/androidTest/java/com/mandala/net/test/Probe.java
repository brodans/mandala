package com.mandala.net.test;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Berjalan di proses dan UID paket uji sendiri, jadi mewakili aplikasi lain di HP. Ditulis dalam
 * Java karena pustaka Kotlin hanya ada di APK aplikasi.
 */
public class Probe extends ContentProvider {
    @Override
    public boolean onCreate() {
        return true;
    }

    /** Membuka alamat [url] dan mengembalikan kode HTTP beserta isinya; kode 0 berarti gagal. */
    @Override
    public Bundle call(String method, String url, Bundle extras) {
        Bundle result = new Bundle();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            c.setRequestProperty("Connection", "close");
            result.putInt("kode", c.getResponseCode());
            byte[] buffer = new byte[256];
            InputStream in = c.getInputStream();
            int n = in == null ? 0 : in.read(buffer);
            result.putString("isi", n > 0 ? new String(buffer, 0, n, "UTF-8").trim() : "");
            c.disconnect();
        } catch (Exception e) {
            result.putString("galat", String.valueOf(e));
        }
        return result;
    }

    @Override
    public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        return null;
    }

    @Override
    public String getType(Uri u) {
        return null;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        return null;
    }

    @Override
    public int delete(Uri u, String s, String[] a) {
        return 0;
    }

    @Override
    public int update(Uri u, ContentValues v, String s, String[] a) {
        return 0;
    }
}
