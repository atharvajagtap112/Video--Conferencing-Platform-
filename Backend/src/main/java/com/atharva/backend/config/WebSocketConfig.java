package com.atharva.backend.config;



import com.atharva.backend.auth.JwtService;
import com.atharva.backend.auth.entity.User;
import com.atharva.backend.repository.ParticipantRepository;
import com.atharva.backend.repository.UserRepository;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.web.socket.config.annotation.*;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final String ROOM_TOPIC = "/topic/room-";
    private static final String USER_QUEUE = "/user/queue/signal";
    /** Meeting ids look like abc-defg-hij (hex); anything else, wildcards included, is refused. */
    private static final java.util.regex.Pattern MEETING_ID = java.util.regex.Pattern.compile("[A-Za-z0-9-]{1,64}");

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final ParticipantRepository participantRepository;

    public WebSocketConfig(JwtService jwtService, UserRepository userRepository, ParticipantRepository participantRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.participantRepository = participantRepository;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Server → Client: messages sent to /topic/* or /queue/*
        registry.enableSimpleBroker("/topic", "/queue");// in memory storage area client subcribe this
        // Client → Server: messages sent to /app/*
        registry.setApplicationDestinationPrefixes("/app"); //This is for sending messages after you're connected.
         //Frontend:
        //
        //stompClient.publish({
        //    destination: "/app/chat",
        //    body: JSON.stringify(msg)
        //});

    }



    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Clients connect here: ws://localhost:8080/ws
        registry.addEndpoint("/ws")
                //ws
                //
                //This is just the connection endpoint.
                //After the connection is established, you normally don't use /ws again.
                .setAllowedOriginPatterns("*")
                .withSockJS(); // Fallback for browsers without WebSocket
    }


    //const socket = new SockJS("http://localhost:8080/ws");
    //
    //or
    //
    //const socket = new WebSocket("ws://localhost:8080/ws");

    
    
    
    // ═��══════════════════════════════════════════
    // THIS is what maps "bob" → his WebSocket session
    // ════════════════════════════════════════════
    //It's used when you want user-specific messaging instead of broadcasting to everyone.
     //Similar to a Servlet Filter or Spring Security Filter, but for WebSocket messages.
    //This interceptor runs when a WebSocket client connects, extracts the user's identity
    // (username/JWT), and stores it as a Principal in the WebSocket session so Spring can later
    // send messages to that specific user using convertAndSendToUser().
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null || accessor.getCommand() == null) return message;

                switch (accessor.getCommand()) {
                    case CONNECT, STOMP -> { // STOMP is the protocol's alias for CONNECT; both must check the JWT
                        // Identity comes from the JWT, never from a header the client could set to anyone's name.
                        String auth = accessor.getFirstNativeHeader("Authorization");
                        String token = auth != null && auth.startsWith("Bearer ") ? auth.substring(7) : null;
                        if (token == null || !jwtService.isTokenValid(token)) throw new MessagingException("Unauthorized");
                        User user = userRepository.findById(jwtService.extractUserId(token))
                                .orElseThrow(() -> new MessagingException("Unauthorized"));
                        accessor.setUser(new StompPrincipal(user.getUsername()));
                    }
                    case SUBSCRIBE -> {
                        // Deny by default: the simple broker treats subscriptions as Ant patterns, so "/topic/**"
                        // would receive every room. Only the two exact destinations the app uses are allowed.
                        String dest = accessor.getDestination();
                        if (accessor.getUser() == null || dest == null) throw new MessagingException("Unauthorized");
                        if (dest.equals(USER_QUEUE)) return message;
                        String meetingId = dest.startsWith(ROOM_TOPIC) ? dest.substring(ROOM_TOPIC.length()) : "";
                        if (!MEETING_ID.matcher(meetingId).matches()
                                || !participantRepository.isMember(accessor.getUser().getName(), meetingId)) {
                            throw new MessagingException("Not a participant of this meeting");
                        }
                    }
                    case SEND -> {
                        // Clients may only send to @MessageMapping handlers; a direct SEND to /topic/** would skip
                        // the controller's membership check and sender stamping.
                        String dest = accessor.getDestination();
                        if (dest == null || !dest.startsWith("/app/")) throw new MessagingException("Forbidden destination");
                    }
                    case UNSUBSCRIBE, DISCONNECT, ACK, NACK -> { }
                    // Deny by default: MESSAGE/RECEIPT/ERROR are server-to-client frames; a client-sent MESSAGE
                    // would otherwise be fanned out by the simple broker to a topic's subscribers.
                    default -> throw new MessagingException("Unsupported frame: " + accessor.getCommand());
                }
                return message;
            }
        });
    }
}
