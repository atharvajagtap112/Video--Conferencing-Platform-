package com.atharva.backend.sfu;

import com.atharva.backend.sfu.dto.SfuTokenResponse;
import io.livekit.server.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.concurrent.TimeUnit;

@Service
@Slf4j
public class LiveKitService {

    private final String apiKey;
    private final String apiSecret;
    private final String livekitUrl;   // what browsers connect to
    private final String serverUrl;    // what this backend calls; differs inside Docker (livekit:7880 vs localhost:7880)

    public LiveKitService(
            @Value("${livekit.api.key}") String apiKey,
            @Value("${livekit.api.secret}") String apiSecret,
            @Value("${livekit.url}") String livekitUrl,
            @Value("${livekit.server-url:}") String serverUrl
    ) {
        this.apiKey = apiKey;
        this.apiSecret = apiSecret;
        this.livekitUrl = livekitUrl;
        this.serverUrl = serverUrl.isBlank() ? livekitUrl : serverUrl;
    }

    /**
     * Generate a LiveKit JWT access token for a participant.
     *
     * @param roomName   The meeting ID (used as the LiveKit room name)
     * @param identity   The username (unique participant identity)
     * @param isHost     If true, grants extra permissions (e.g., room admin)
     * @return SfuTokenResponse containing the token and server URL
     */
    public SfuTokenResponse generateToken(String roomName, String identity, boolean isHost) {
        try {
            AccessToken token = new AccessToken(apiKey, apiSecret);
            token.setName(identity);
            token.setIdentity(identity);

            // Each grant is its own class — pass them all into addGrants()
            if (isHost) {
                token.addGrants(
                        new RoomJoin(true),
                        new RoomName(roomName),
                        new CanPublish(true),
                        new CanSubscribe(true),
                        new RoomAdmin(true)      // Host can mute/kick others
                );
            } else {
                token.addGrants(
                        new RoomJoin(true),
                        new RoomName(roomName),
                        new CanPublish(true),
                        new CanSubscribe(true)
                );
            }

            // TTL is in MILLISECONDS (defaults to 6 hours)
            token.setTtl(TimeUnit.MILLISECONDS.convert(6, TimeUnit.HOURS));

            String jwt = token.toJwt();

            log.info("Generated LiveKit token for {} in room {} (host={})",
                    identity, roomName, isHost);

            return new SfuTokenResponse(jwt, livekitUrl);

        } catch (Exception e) {
            log.error("Failed to generate LiveKit token", e);
            throw new RuntimeException("SFU token generation failed", e);
        }
    }

    /** Ends the call for everyone. Best-effort: the room is already closed in our database either way. */
    public void endRoom(String roomName) {
        try {
            String httpUrl = serverUrl.replaceFirst("^ws", "http"); // ws://host:7880 → http://host:7880 (wss → https)
            var response = RoomServiceClient.createClient(httpUrl, apiKey, apiSecret).deleteRoom(roomName).execute();
            if (!response.isSuccessful() && response.code() != 404) { // 404: nobody was connected
                log.warn("LiveKit could not end room {}: HTTP {}", roomName, response.code());
            }
        } catch (Exception e) {
            log.warn("LiveKit could not end room {}: {}", roomName, e.getMessage());
        }
    }
}
