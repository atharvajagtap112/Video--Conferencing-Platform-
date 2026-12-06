package com.atharva.backend.ai.service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Speech recognition misspells names (Meera → "Mira", Leela → "Lila"), and a small model then refuses to
 * connect the question's spelling to the transcript's. This finds, for each name in the question that the
 * excerpts don't contain, a transcript name that sounds the same (Soundex) AND is spelled almost the same
 * (≤ 2 edits). Requiring both keeps false matches out: Meera/Mary share a Soundex code but are 3 edits apart.
 */
final class NameMatcher {

    private static final Pattern NAME = Pattern.compile("\\b[A-Z][a-z]{3,}\\b");

    private NameMatcher() {}

    /** question-spelling → transcript-spelling, for names whose exact spelling isn't in the excerpts. */
    static Map<String, String> aliases(String question, String excerpts) {
        Set<String> words = new HashSet<>(Arrays.asList(excerpts.toLowerCase(Locale.ROOT).split("\\W+")));
        Set<String> transcriptNames = new LinkedHashSet<>();
        for (Matcher m = NAME.matcher(excerpts); m.find(); ) transcriptNames.add(m.group());

        Map<String, String> out = new LinkedHashMap<>();
        for (Matcher m = NAME.matcher(question); m.find(); ) {
            String asked = m.group();
            if (words.contains(asked.toLowerCase(Locale.ROOT))) continue; // spelled the same somewhere: nothing to fix
            for (String heard : transcriptNames) {
                if (soundex(asked).equals(soundex(heard))
                        && levenshtein(asked.toLowerCase(Locale.ROOT), heard.toLowerCase(Locale.ROOT)) <= 2) {
                    out.put(asked, heard);
                    break;
                }
            }
        }
        return out;
    }

    /** American Soundex: first letter + 3 digits for the consonant sounds that follow. */
    static String soundex(String s) {
        String codes = "01230120022455012623010202"; // a..z
        String w = s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z]", "");
        if (w.isEmpty()) return "";
        StringBuilder sb = new StringBuilder().append(w.charAt(0));
        char last = codes.charAt(w.charAt(0) - 'A');
        for (int i = 1; i < w.length() && sb.length() < 4; i++) {
            char c = w.charAt(i), code = codes.charAt(c - 'A');
            if (code != '0' && code != last) sb.append(code);
            if (c != 'H' && c != 'W') last = code; // H/W don't separate equal codes; vowels do
        }
        while (sb.length() < 4) sb.append('0');
        return sb.toString();
    }

    static int levenshtein(String a, String b) {
        int[] prev = new int[b.length() + 1], cur = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            cur[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                cur[j] = Math.min(Math.min(cur[j - 1], prev[j]) + 1, prev[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
            }
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[b.length()];
    }
}
