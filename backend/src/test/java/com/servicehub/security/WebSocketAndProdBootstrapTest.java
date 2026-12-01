package com.servicehub.security;

import com.servicehub.config.ProdBootstrapInitializer;
import com.servicehub.model.Rol;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ConfiguracionPlataformaRepository;
import com.servicehub.repository.DistritoRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.PortfolioWorkRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class WebSocketAndProdBootstrapTest {

    @Autowired
    private StompAuthChannelInterceptor stompInterceptor;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private DistritoRepository distritoRepository;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    @Autowired
    private ConfiguracionPlataformaRepository configuracionRepository;

    @Autowired
    private TecnicoRepository tecnicoRepository;

    @Autowired
    private PortfolioWorkRepository portfolioWorkRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private final MessageChannel dummyChannel = (message, timeout) -> true;

    @Test
    @Transactional
    @DisplayName("STOMP WebSocket: exige JWT válido en CONNECT y restringe suscripciones por rol/propiedad")
    void stompInterceptorEnforcesJwtAndScopedTopics() {
        // 1. CONNECT sin Authorization -> AccessDeniedException
        StompHeaderAccessor noAuthConnect = StompHeaderAccessor.create(StompCommand.CONNECT);
        noAuthConnect.setLeaveMutable(true);
        Message<byte[]> noAuthMsg = MessageBuilder.createMessage(new byte[0], noAuthConnect.getMessageHeaders());
        assertThrows(AccessDeniedException.class, () -> stompInterceptor.preSend(noAuthMsg, dummyChannel));

        // 2. CONNECT con JWT de cliente -> autentica y asigna Principal
        Usuario clienteUser = usuarioRepository.findByUsername("cliente").orElseThrow();
        Long ownClienteId = clienteUser.getCliente().getId();
        String clienteJwt = jwtService.generateToken(clienteUser);

        StompHeaderAccessor clientConnect = StompHeaderAccessor.create(StompCommand.CONNECT);
        clientConnect.setNativeHeader("Authorization", "Bearer " + clienteJwt);
        clientConnect.setLeaveMutable(true);
        Message<byte[]> clientConnectMsg = MessageBuilder.createMessage(new byte[0], clientConnect.getMessageHeaders());
        Message<?> authenticatedMsg = stompInterceptor.preSend(clientConnectMsg, dummyChannel);
        StompHeaderAccessor authAccessor = StompHeaderAccessor.wrap(authenticatedMsg);
        assertInstanceOf(Authentication.class, authAccessor.getUser());
        Authentication clientPrincipal = (Authentication) authAccessor.getUser();

        // 3. Cliente puede suscribirse a su propio canal, pero NO al de otro cliente ni a /topic/admin/solicitudes ni /topic/solicitudes
        Message<byte[]> ownSub = buildSubscribe("/topic/clientes/" + ownClienteId + "/solicitudes", clientPrincipal);
        assertDoesNotThrow(() -> stompInterceptor.preSend(ownSub, dummyChannel));

        Message<byte[]> otherSub = buildSubscribe("/topic/clientes/99999/solicitudes", clientPrincipal);
        assertThrows(AccessDeniedException.class, () -> stompInterceptor.preSend(otherSub, dummyChannel));

        Message<byte[]> globalSub = buildSubscribe("/topic/solicitudes", clientPrincipal);
        assertThrows(AccessDeniedException.class, () -> stompInterceptor.preSend(globalSub, dummyChannel));

        Message<byte[]> adminSubFromClient = buildSubscribe("/topic/admin/solicitudes", clientPrincipal);
        assertThrows(AccessDeniedException.class, () -> stompInterceptor.preSend(adminSubFromClient, dummyChannel));

        // 4. ADMIN puede suscribirse a /topic/admin/solicitudes
        Usuario adminUser = usuarioRepository.findByUsername("admin").orElseThrow();
        StompHeaderAccessor adminConnect = StompHeaderAccessor.create(StompCommand.CONNECT);
        adminConnect.setNativeHeader("Authorization", "Bearer " + jwtService.generateToken(adminUser));
        adminConnect.setLeaveMutable(true);
        Authentication adminPrincipal = (Authentication) StompHeaderAccessor.wrap(
                stompInterceptor.preSend(MessageBuilder.createMessage(new byte[0], adminConnect.getMessageHeaders()), dummyChannel)
        ).getUser();

        Message<byte[]> adminSub = buildSubscribe("/topic/admin/solicitudes", adminPrincipal);
        assertDoesNotThrow(() -> stompInterceptor.preSend(adminSub, dummyChannel));
    }

    @Test
    @Transactional
    @DisplayName("ProdBootstrapInitializer: siembra catálogos, crea ADMIN inicial idempotentemente y valida longitud de clave")
    void prodBootstrapInitializerSeedsCatalogsAndAdminIdempotently() {
        ProdBootstrapInitializer initializer = new ProdBootstrapInitializer(
                distritoRepository,
                especialidadRepository,
                configuracionRepository,
                usuarioRepository,
                tecnicoRepository,
                portfolioWorkRepository,
                passwordEncoder
        );
        ReflectionTestUtils.setField(initializer, "adminUsername", "prod.admin.test");
        ReflectionTestUtils.setField(initializer, "adminPassword", "ProdAdmin2026!");
        ReflectionTestUtils.setField(initializer, "seedDemoCatalog", true);

        initializer.run();
        assertTrue(distritoRepository.count() > 0);
        assertTrue(especialidadRepository.count() > 0);
        assertTrue(configuracionRepository.count() > 0);
        Usuario createdAdmin = usuarioRepository.findByUsername("prod.admin.test").orElse(null);
        assertNotNull(createdAdmin);
        assertEquals(Rol.ADMIN, createdAdmin.getRol());
        assertTrue(tecnicoRepository.findByDni("44821903").isPresent());

        long countAfterFirstRun = usuarioRepository.count();
        initializer.run(); // Segunda ejecución debe ser idempotente
        assertEquals(countAfterFirstRun, usuarioRepository.count());

        // Clave corta en bootstrap ADMIN -> rechazada
        ReflectionTestUtils.setField(initializer, "adminUsername", "prod.admin.short");
        ReflectionTestUtils.setField(initializer, "adminPassword", "1234");
        assertThrows(IllegalStateException.class, initializer::run);
    }

    private Message<byte[]> buildSubscribe(String destination, Authentication user) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setDestination(destination);
        accessor.setSubscriptionId("sub-1");
        accessor.setUser(user);
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
