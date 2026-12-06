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
                    case CONNECT -> {
                        // Identity comes from the JWT, never from a header the client could set to anyone's name.
                        String auth = accessor.getFirstNativeHeader("Authorization");
                        String token = auth != null && auth.startsWith("Bearer ") ? auth.substring(7) : null;
                        if (token == null || !jwtService.isTokenValid(token)) throw new MessagingException("Unauthorized");
                        User user = userRepository.findById(jwtService.extractUserId(token))
                                .orElseThrow(() -> new MessagingException("Unauthorized"));
                        accessor.setUser(new StompPrincipal(user.getUsername()));
                    }
                    case SUBSCRIBE -> {
                        String dest = accessor.getDestination();
                        if (dest != null && dest.startsWith(ROOM_TOPIC)) {
                            if (accessor.getUser() == null
                                    || !participantRepository.isMember(accessor.getUser().getName(), dest.substring(ROOM_TOPIC.length()))) {
                                throw new MessagingException("Not a participant of this meeting");
                            }
                        }
                    }
                    default -> { }
                }
                return message;
            }
        });
    }
}
