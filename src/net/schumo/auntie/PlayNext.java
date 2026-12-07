package net.schumo.auntie;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.tv.TvContract;
import android.media.tv.TvContract.WatchNextPrograms;
import android.net.Uri;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Keeps the TV home screen's "Play Next" row in step with the current BBC profile's Continue Watching list.
 *
 * <p>Each episode becomes one card, keyed by its BBC programme id. Cards are updated in place (their browsable
 * flag, which the launcher owns, is never touched); episodes that leave Continue Watching are deleted.
 * Choosing a card opens the episode's page in Auntie.
 */
final class PlayNext {

    private static final String TAG = "Auntie";
    private static final int MAX_CARDS = 20;
    private static final Pattern EPISODE_URL =
            Pattern.compile("^https://www\\.bbc\\.co\\.uk/iplayer/episode/([a-z0-9]{8,12})(/[a-z0-9-]*)?$");
    private static final String IMAGE_PREFIX = "https://ichef.bbci.co.uk/";

    private static final String[] EXISTING_COLUMNS = {
            WatchNextPrograms._ID,
            WatchNextPrograms.COLUMN_INTERNAL_PROVIDER_ID,
            WatchNextPrograms.COLUMN_LAST_PLAYBACK_POSITION_MILLIS,
            WatchNextPrograms.COLUMN_LAST_ENGAGEMENT_TIME_UTC_MILLIS,
    };

    private PlayNext() {
    }

    /** One Continue Watching episode, checked and trimmed. */
    static final class Episode {
        final String id;
        final String url;
        final String title;
        final String subtitle;
        final String description;
        final String image;
        final long positionMs;
        final long durationMs;
        /** The next episode to watch, not yet started (rather than one to continue). */
        final boolean next;

        private Episode(String id, String url, String title, String subtitle, String description, String image,
                        long positionMs, long durationMs, boolean next) {
            this.id = id;
            this.url = url;
            this.title = title;
            this.subtitle = subtitle;
            this.description = description;
            this.image = image;
            this.positionMs = positionMs;
            this.durationMs = durationMs;
            this.next = next;
        }
    }

    /**
     * Reads the list sent by the page. Anything that isn't an iPlayer episode is dropped.
     *
     * @param json array of {url, title, subtitle, description, image, next, positionMs, durationMs}
     */
    static List<Episode> parse(String json) throws Exception {
        JSONArray array = new JSONArray(json);
        List<Episode> episodes = new ArrayList<>();
        for (int i = 0; i < array.length() && episodes.size() < MAX_CARDS; i++) {
            JSONObject item = array.getJSONObject(i);
            Matcher url = EPISODE_URL.matcher(item.optString("url"));
            String title = text(item, "title");
            if (!url.matches() || title.isEmpty()) {
                continue;
            }
            String image = item.optString("image");
            long duration = Math.max(0, item.optLong("durationMs"));
            long position = Math.max(0, Math.min(item.optLong("positionMs"), duration));
            episodes.add(new Episode(url.group(1), url.group(0), title, text(item, "subtitle"),
                    text(item, "description"), image.startsWith(IMAGE_PREFIX) ? image : null, position, duration,
                    item.optBoolean("next")));
        }
        return episodes;
    }

    /** Makes Auntie's cards in the Play Next row match {@code episodes}, in that order (most recent first). */
    static void replace(Context context, List<Episode> episodes) {
        ContentResolver resolver = context.getContentResolver();
        Map<String, long[]> existing = new HashMap<>();
        try (Cursor rows = resolver.query(WatchNextPrograms.CONTENT_URI, EXISTING_COLUMNS, null, null, null)) {
            while (rows != null && rows.moveToNext()) {
                existing.put(rows.getString(1), new long[]{rows.getLong(0), rows.getLong(2), rows.getLong(3)});
            }
        }

        long now = System.currentTimeMillis();
        int added = 0;
        int updated = 0;
        for (int i = 0; i < episodes.size(); i++) {
            Episode episode = episodes.get(i);
            long[] row = existing.remove(episode.id);
            boolean watchedSince = row == null || row[1] != episode.positionMs;
            ContentValues values = values(context, episode, watchedSince ? now - i * 1000L : row[2]);
            if (row == null) {
                resolver.insert(WatchNextPrograms.CONTENT_URI, values);
                added++;
            } else {
                resolver.update(TvContract.buildWatchNextProgramUri(row[0]), values, null, null);
                updated++;
            }
        }
        for (long[] gone : existing.values()) {
            resolver.delete(TvContract.buildWatchNextProgramUri(gone[0]), null, null);
        }
        Log.i(TAG, "Play Next: " + added + " added, " + updated + " updated, " + existing.size() + " removed");
    }

    private static ContentValues values(Context context, Episode episode, long engagedAt) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(episode.url))
                .setClassName(context, MainActivity.class.getName());
        ContentValues values = new ContentValues();
        values.put(WatchNextPrograms.COLUMN_INTERNAL_PROVIDER_ID, episode.id);
        values.put(WatchNextPrograms.COLUMN_WATCH_NEXT_TYPE,
                episode.next ? WatchNextPrograms.WATCH_NEXT_TYPE_NEXT : WatchNextPrograms.WATCH_NEXT_TYPE_CONTINUE);
        values.put(WatchNextPrograms.COLUMN_TYPE, WatchNextPrograms.TYPE_TV_EPISODE);
        values.put(WatchNextPrograms.COLUMN_TITLE, episode.title);
        values.put(WatchNextPrograms.COLUMN_EPISODE_TITLE, episode.subtitle.isEmpty() ? null : episode.subtitle);
        values.put(WatchNextPrograms.COLUMN_SHORT_DESCRIPTION,
                episode.description.isEmpty() ? null : episode.description);
        values.put(WatchNextPrograms.COLUMN_POSTER_ART_URI, episode.image);
        values.put(WatchNextPrograms.COLUMN_POSTER_ART_ASPECT_RATIO, WatchNextPrograms.ASPECT_RATIO_16_9);
        values.put(WatchNextPrograms.COLUMN_INTENT_URI, open.toUri(Intent.URI_INTENT_SCHEME));
        values.put(WatchNextPrograms.COLUMN_LAST_ENGAGEMENT_TIME_UTC_MILLIS, engagedAt);
        if (!episode.next && episode.durationMs > 0) {
            values.put(WatchNextPrograms.COLUMN_DURATION_MILLIS, (int) Math.min(episode.durationMs, Integer.MAX_VALUE));
            values.put(WatchNextPrograms.COLUMN_LAST_PLAYBACK_POSITION_MILLIS,
                    (int) Math.min(episode.positionMs, Integer.MAX_VALUE));
        }
        return values;
    }

    private static String text(JSONObject item, String key) {
        String value = item.optString(key, "").trim();
        return value.length() > 200 ? value.substring(0, 200) : value;
    }
}
