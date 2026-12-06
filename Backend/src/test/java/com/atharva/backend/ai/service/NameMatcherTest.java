package com.atharva.backend.ai.service;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class NameMatcherTest {

    private static final String EXCERPTS =
            "Anita: I suggest we offer Mira eighteen lakh. Rohit: Lila from delivery flagged scope creep. Mary agreed.";

    @Test
    void mapsMisspelledNamesToTranscriptSpelling() {
        assertEquals(Map.of("Meera", "Mira"), NameMatcher.aliases("What salary are we offering Meera?", EXCERPTS));
        assertEquals(Map.of("Leela", "Lila"), NameMatcher.aliases("Which risk did Leela raise?", EXCERPTS));
    }

    @Test
    void leavesUnrelatedOrExactNamesAlone() {
        assertEquals(Map.of(), NameMatcher.aliases("What did Meenakshi say?", EXCERPTS));   // different name
        assertEquals(Map.of(), NameMatcher.aliases("When is Leena's review?", EXCERPTS));   // L500 vs Lila L400
        assertEquals(Map.of(), NameMatcher.aliases("What did Anita offer?", EXCERPTS));     // spelled the same
        assertEquals(Map.of(), NameMatcher.aliases("What did Marie say?", "Marco agreed")); // M600 vs M620
    }

    @Test
    void soundexMatchesKnownValues() {
        assertEquals("R163", NameMatcher.soundex("Robert"));
        assertEquals("R163", NameMatcher.soundex("Rupert"));
        assertEquals("A261", NameMatcher.soundex("Ashcraft")); // H between same codes
        assertEquals("T522", NameMatcher.soundex("Tymczak"));
        assertEquals("P236", NameMatcher.soundex("Pfister"));
    }
}
