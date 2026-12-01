package com.servicehub.service;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Servicio que implementa la lógica de registro dual (Cliente o Técnico) y
 * autenticación con emisión de JWT.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

        private final UsuarioRepository usuarioRepository;
        private final ClienteRepository clienteRepository;
        private final TecnicoRepository tecnicoRepository;
        private final EspecialidadRepository especialidadRepository;
        private final com.servicehub.repository.DistritoRepository distritoRepository;
        private final PasswordEncoder passwordEncoder;
        private final JwtService jwtService;
        private final AuthenticationManager authenticationManager;
        private final PrivacyComplianceService privacyComplianceService;
        private final com.servicehub.service.identity.IdentityVerificationProvider identityVerificationProvider;

        private static final java.util.Set<String> RESERVADOS = java.util.Set.of("admin", "administrator", "root",
                        "soporte", "servicehub", "sistema");

        private boolean isBlank(String s) {
                return s == null || s.isBlank();
        }

        private com.servicehub.model.Distrito resolverDistrito(String nombre) {
                return resolverDistrito(nombre, null);
        }

        private com.servicehub.model.Distrito resolverDistrito(String nombre, String ciudad) {
                if (isBlank(nombre))
                        return null;
                String clean = nombre.trim();
                return distritoRepository.findByNombreIgnoreCase(clean)
                                .map(existing -> {
                                        if (!isBlank(ciudad) && (isBlank(existing.getZona())
                                                        || "Lima Metropolitana".equalsIgnoreCase(existing.getZona()))) {
                                                existing.setZona(ciudad.trim());
                                                return distritoRepository.save(existing);
                                        }
                                        return existing;
                                })
                                .orElseGet(() -> distritoRepository
                                                .save(com.servicehub.model.Distrito.builder()
                                                                .nombre(clean)
                                                                .zona(!isBlank(ciudad) ? ciudad.trim() : "Lima")
                                                                .build()));
        }

        @Transactional
        public AuthResponse register(RegisterRequest request) {
                return register(request, "127.0.0.1", "ServiceHub-Internal");
        }

        /**
         * Registra un nuevo usuario con rol CLIENTE o TECNICO, registra consentimiento Ley N° 29733,
         * persiste en BD y emite JWT (salvo TECNICO, que queda pendiente de aprobación).
         */
        @Transactional
        public AuthResponse register(RegisterRequest request, String ipAddress, String userAgent) {
                com.servicehub.security.PasswordPolicy.validate(request.getPassword());
                String username = request.getUsername().trim().toLowerCase(java.util.Locale.ROOT);
                if (RESERVADOS.contains(username)) {
                        throw new IllegalArgumentException("Ese nombre de usuario no está disponible");
                }
                if (usuarioRepository.existsByUsername(username)) {
                        throw new IllegalStateException("El nombre de usuario '" + username
                                        + "' ya se encuentra registrado");
                }

                // Determinar rol: si solicita TECNICO se asigna TECNICO; de lo contrario
                // CLIENTE por defecto
                Rol rolAsignado = Rol.CLIENTE;
                if (request.getRol() != null && "TECNICO".equalsIgnoreCase(request.getRol().trim())) {
                        rolAsignado = Rol.TECNICO;
                }

                boolean tienePerfil = rolAsignado == Rol.TECNICO || !isBlank(request.getNombre());
                if (tienePerfil && !Boolean.TRUE.equals(request.getPrivacyAccepted())) {
                        throw new IllegalArgumentException(
                                        "Debes aceptar la Política de Privacidad y el tratamiento de datos personales (Ley N° 29733) para registrarte.");
                }

                String langInicial = normalizeOptionalLanguage(request.getPreferredLanguage());
                Usuario usuario = Usuario.builder()
                                .username(username)
                                .password(passwordEncoder.encode(request.getPassword()))
                                .rol(rolAsignado)
                                .activo(true)
                                .preferredLanguage(langInicial)
                                .build();

                Long tecnicoId = null;

                if (rolAsignado == Rol.TECNICO) {
                        // Flujo de registro de TÉCNICO: queda PENDIENTE hasta aprobación del administrador
                        if (request.getEspecialidadId() == null) {
                                throw new IllegalArgumentException(
                                                "La especialidad es obligatoria para registrarse como técnico");
                        }
                        Especialidad esp = especialidadRepository.findById(request.getEspecialidadId())
                                        .orElseThrow(() -> new ResourceNotFoundException(
                                                        "Especialidad no encontrada id: "
                                                                        + request.getEspecialidadId()));

                        if (isBlank(request.getNombre()) || isBlank(request.getApellido())
                                        || isBlank(request.getDni()) || isBlank(request.getEmail())) {
                                throw new IllegalArgumentException(
                                                "Nombre, apellido, DNI y correo personal son obligatorios para registrarse como técnico");
                        }
                        validarFormatoPerfil(request, true);
                        if (tecnicoRepository.existsByDni(request.getDni().trim())) {
                                throw new IllegalStateException(
                                                "El DNI '" + request.getDni() + "' ya se encuentra registrado");
                        }

                        usuario.setActivo(false);

                        com.servicehub.model.Distrito distTec = resolverDistrito(request.getDistrito());
                        Tecnico tecnico = Tecnico.builder()
                                        .nombre(request.getNombre().trim())
                                        .apellido(request.getApellido().trim())
                                        .dni(request.getDni().trim())
                                        .email(request.getEmail().trim())
                                        .telefono(request.getTelefono())
                                        .distrito(distTec)
                                        .especialidad(esp)
                                        .estado(EstadoTecnico.PENDIENTE)
                                        .availableNow(false)
                                        .accountStatus("pendiente")
                                        .bio(!isBlank(request.getBio()) ? request.getBio().trim()
                                                        : "Técnico especialista registrado en ServiceHub.")
                                        .aniosExperiencia(request.getAniosExperiencia() != null
                                                        ? request.getAniosExperiencia() : 2)
                                        .tarifaBase(request.getTarifaBase() != null ? request.getTarifaBase() : 80.0)
                                        .horario(!isBlank(request.getHorario()) ? request.getHorario().trim()
                                                        : "Lun–Sáb 08:00 - 20:00")
                                        .calificacion(5.0)
                                        .porcentajeRecomendacion(100)
                                        .serviciosCompletados(0)
                                        .verificadoPorHub(false)
                                        .emailVerified(false)
                                        .phoneVerified(false)
                                        .joinedAt(java.time.LocalDate.now().toString())
                                        .build();

                        String dniFrontKey = AccountVerificationService.normalizePrivateDocumentKey(
                                        request.getDniUrl(), "DNI frente");
                        String dniBackKey = AccountVerificationService.normalizePrivateDocumentKey(
                                        request.getDniBackUrl(), "DNI reverso");
                        String selfieKey = AccountVerificationService.normalizePrivateDocumentKey(
                                        request.getSelfieUrl(), "Selfie con DNI");
                        String policeKey = AccountVerificationService.normalizePrivateDocumentKey(
                                        request.getPoliceRecordUrl(), "Antecedentes policiales");
                        String certKey = AccountVerificationService.normalizePrivateDocumentKey(
                                        request.getSpecialtyCertUrl(), "Certificado de especialidad");

                        com.servicehub.model.TecnicoVerificacion.TecnicoVerificacionBuilder verifBuilder =
                                        com.servicehub.model.TecnicoVerificacion.builder()
                                                        .tecnico(tecnico)
                                                        .approvalStatus("pendiente")
                                                        .dniUrl(dniFrontKey)
                                                        .dniBackUrl(dniBackKey)
                                                        .policeRecordUrl(policeKey)
                                                        .specialtyCertUrl(certKey)
                                                        .selfieUrl(selfieKey);

                        if (identityVerificationProvider != null) {
                                var idCheck = identityVerificationProvider.verifyDni(
                                                tecnico.getDni(), tecnico.getNombre(), tecnico.getApellido());
                                if (idCheck != null) {
                                        verifBuilder.identityProvider(idCheck.providerName())
                                                        .identityStatus(idCheck.status())
                                                        .identityVerifiedName(idCheck.registeredFullName())
                                                        .identityCheckedAt(idCheck.checkedAt());
                                }
                        }
                        tecnico.setVerificacion(verifBuilder.build());
                        if (distTec != null)
                                tecnico.getDistritosCobertura().add(distTec);
                        tecnico = tecnicoRepository.save(tecnico);
                        tecnicoId = tecnico.getId();
                        usuario.setTecnico(tecnico);
                } else if (request.getNombre() != null && !request.getNombre().isBlank()) {
                        // Flujo de registro integral de CLIENTE
                        if (request.getDni() == null || request.getDni().isBlank()) {
                                throw new IllegalArgumentException(
                                                "El DNI es obligatorio para registrar el perfil de cliente");
                        }
                        if (clienteRepository.existsByDni(request.getDni().trim())) {
                                throw new IllegalStateException(
                                                "El DNI '" + request.getDni() + "' ya se encuentra registrado");
                        }
                        if (request.getEmail() == null || request.getEmail().isBlank()) {
                                throw new IllegalArgumentException(
                                                "El correo electrónico personal es obligatorio para registrar el perfil de cliente");
                        }
                        validarFormatoPerfil(request, false);
                        String email = request.getEmail().trim();
                        if (clienteRepository.existsByEmail(email)) {
                                throw new IllegalStateException("El correo '" + email + "' ya se encuentra registrado");
                        }

                        Cliente cliente = Cliente.builder()
                                        .nombre(request.getNombre().trim())
                                        .apellido(request.getApellido() != null ? request.getApellido().trim() : "")
                                        .dni(request.getDni().trim())
                                        .email(email)
                                        .telefono(request.getTelefono())
                                        .direccion(request.getDireccion() != null ? request.getDireccion() : "")
                                        .distrito(resolverDistrito(request.getDistrito()))
                                        .activo(true)
                                        .accountStatus("activo")
                                        .emailVerified(false)
                                        .phoneVerified(false)
                                        .joinedAt(java.time.LocalDate.now().toString())
                                        .build();
                        cliente = clienteRepository.save(cliente);
                        usuario.setCliente(cliente);
                }

                Usuario savedUsuario = usuarioRepository.save(usuario);
                if (savedUsuario != null) {
                        usuario = savedUsuario;
                }
                if (privacyComplianceService != null && Boolean.TRUE.equals(request.getPrivacyAccepted())) {
                        privacyComplianceService.registrarConsentimiento(usuario, ipAddress, userAgent);
                }

                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                if (rolAsignado == Rol.TECNICO) {
                        return AuthResponse.builder()
                                        .token(null)
                                        .username(usuario.getUsername())
                                        .rol(usuario.getRol().name())
                                        .tecnicoId(tecnicoId)
                                        .nombre(nombreCompleto)
                                        .emailVerified(false)
                                        .phoneVerified(false)
                                        .preferredLanguage(resolveLanguage(usuario))
                                        .mensaje("Solicitud recibida. Verifica tu correo y teléfono para que un administrador pueda aprobar tu cuenta.")
                                        .build();
                }

                String jwtToken = jwtService.generateToken(usuario);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .emailVerified(resolverEmailVerified(usuario))
                                .phoneVerified(resolverPhoneVerified(usuario))
                                .preferredLanguage(resolveLanguage(usuario))
                                .mensaje("Cuenta de cliente registrada correctamente")
                                .build();
        }

        /**
         * Valida credenciales con AuthenticationManager y emite un token JWT si son
         * correctas.
         */
        @Transactional(readOnly = true)
        public AuthResponse login(LoginRequest request) {
                String username = request.getUsername().trim().toLowerCase(java.util.Locale.ROOT);

                usuarioRepository.findByUsername(username).ifPresent(u -> {
                        if (!u.isEnabled() && passwordEncoder.matches(request.getPassword(), u.getPassword())) {
                                if (u.getTecnico() != null) {
                                        var verif = u.getTecnico().getVerificacion();
                                        String status = verif != null && verif.getApprovalStatus() != null
                                                        ? verif.getApprovalStatus() : "";
                                        if ("rechazado".equalsIgnoreCase(status) || "observado".equalsIgnoreCase(status)
                                                        || "mas_info".equalsIgnoreCase(status)) {
                                                String motivo = verif.getApprovalNote() != null && !verif.getApprovalNote().isBlank()
                                                                ? ": " + verif.getApprovalNote() : "";
                                                throw new com.servicehub.exception.CuentaNoActivaException(
                                                                "Tu postulación de técnico fue observada/rechazada" + motivo
                                                                                + ". Usa «Subsanar documentación» para reenviar tus archivos.");
                                        }
                                        if (u.getTecnico().getEstado() == EstadoTecnico.PENDIENTE) {
                                                throw new com.servicehub.exception.CuentaNoActivaException(
                                                                "Tu cuenta de técnico está pendiente de aprobación por un administrador");
                                        }
                                }
                                throw new com.servicehub.exception.CuentaNoActivaException(
                                                "Tu cuenta está desactivada. Contacta con un administrador");
                        }
                });

                try {
                        authenticationManager.authenticate(
                                        new UsernamePasswordAuthenticationToken(username, request.getPassword()));
                } catch (org.springframework.security.authentication.DisabledException e) {
                        throw new org.springframework.security.authentication.BadCredentialsException(
                                        "Credenciales inválidas");
                }

                Usuario usuario = usuarioRepository.findByUsername(username)
                                .orElseThrow(() -> new IllegalStateException(
                                                "Usuario no encontrado tras autenticación"));

                String jwtToken = jwtService.generateToken(usuario);
                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                Long tecnicoId = resolverTecnicoId(usuario);
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .emailVerified(resolverEmailVerified(usuario))
                                .phoneVerified(resolverPhoneVerified(usuario))
                                .preferredLanguage(resolveLanguage(usuario))
                                .build();
        }

        /**
         * Obtiene los datos del usuario autenticado actual (para restaurar sesión o
         * contexto en frontend).
         */
        @Transactional(readOnly = true)
        public AuthResponse getCurrentUser(String username) {
                Usuario usuario = usuarioRepository.findByUsername(username)
                                .orElseThrow(() -> new IllegalStateException("Usuario no encontrado: " + username));

                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                Long tecnicoId = resolverTecnicoId(usuario);
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .emailVerified(resolverEmailVerified(usuario))
                                .phoneVerified(resolverPhoneVerified(usuario))
                                .preferredLanguage(resolveLanguage(usuario))
                                .build();
        }

        /**
         * Actualiza el perfil del usuario autenticado (Cliente o Técnico).
         * Nunca permite modificar DNI, nombre ni apellido. Permite cambiar username si está disponible
         * y devuelve un nuevo token JWT para mantener activa la sesión.
         */
        @Transactional
        public AuthResponse actualizarMiPerfil(String currentUsername,
                        com.servicehub.dto.auth.UpdateProfileRequest req) {
                Usuario usuario = usuarioRepository.findByUsername(currentUsername)
                                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));

                if (!isBlank(req.getUsername())) {
                        String nuevoUsername = req.getUsername().trim().toLowerCase(java.util.Locale.ROOT);
                        if (!nuevoUsername.matches("^[a-z0-9._-]{3,30}$")) {
                                throw new IllegalArgumentException(
                                                "El nombre de usuario debe tener entre 3 y 30 caracteres (letras, números, punto, guión o guión bajo)");
                        }
                        if (!nuevoUsername.equalsIgnoreCase(usuario.getUsername())) {
                                if (RESERVADOS.contains(nuevoUsername)) {
                                        throw new IllegalArgumentException("Ese nombre de usuario no está disponible");
                                }
                                if (usuarioRepository.existsByUsername(nuevoUsername)) {
                                        throw new IllegalStateException(
                                                        "El nombre de usuario '" + nuevoUsername + "' ya está en uso");
                                }
                                usuario.setUsername(nuevoUsername);
                                usuarioRepository.save(usuario);
                        }
                }

                if (!isBlank(req.getEmail())) {
                        String email = req.getEmail().trim();
                        if (!email.matches("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
                                throw new IllegalArgumentException("El correo electrónico tiene un formato inválido");
                        }
                }

                if (!isBlank(req.getTelefono())) {
                        String tel = req.getTelefono().trim();
                        if (!tel.matches("^(\\+51[\\s-]?)?\\d{3}[\\s-]?\\d{3}[\\s-]?\\d{3}$")) {
                                throw new IllegalArgumentException(
                                                "El teléfono celular debe tener 9 dígitos válidos (opcionalmente con +51)");
                        }
                }

                if (usuario.getRol() == Rol.CLIENTE && usuario.getCliente() != null) {
                        Cliente cli = usuario.getCliente();
                        if (!isBlank(req.getEmail())) {
                                String email = req.getEmail().trim();
                                if (!email.equalsIgnoreCase(cli.getEmail())) {
                                        if (clienteRepository.existsByEmail(email)) {
                                                throw new IllegalStateException("Ya existe otro cliente con ese correo electrónico");
                                        }
                                        cli.setEmailVerified(false);
                                }
                                cli.setEmail(email);
                        }
                        if (req.getTelefono() != null) {
                                String nuevoTel = req.getTelefono().trim();
                                if (!AccountVerificationService.normalizePhoneDigits(nuevoTel)
                                                .equals(AccountVerificationService.normalizePhoneDigits(cli.getTelefono()))) {
                                        cli.setPhoneVerified(false);
                                }
                                cli.setTelefono(nuevoTel);
                        }
                        if (!isBlank(req.getDireccion())) {
                                cli.setDireccion(req.getDireccion().trim());
                        }
                        if (!isBlank(req.getDistrito())) {
                                cli.setDistrito(resolverDistrito(req.getDistrito(), req.getCiudad()));
                        }
                        if (req.getAvatarUrl() != null && !req.getAvatarUrl().isBlank()) {
                                cli.setAvatarUrl(req.getAvatarUrl().trim());
                        }
                        clienteRepository.save(cli);
                } else if (usuario.getRol() == Rol.TECNICO) {
                        Tecnico tec = usuario.getTecnico();
                        if (tec == null) {
                                tec = tecnicoRepository.findByDni(usuario.getUsername())
                                                .or(() -> tecnicoRepository.findByEmailIgnoreCase(usuario.getUsername()))
                                                .orElse(null);
                                if (tec != null) {
                                        usuario.setTecnico(tec);
                                        usuarioRepository.save(usuario);
                                }
                        }
                        if (tec == null) {
                                throw new ResourceNotFoundException("No se encontró el perfil de técnico asociado a la cuenta");
                        }
                        if (!isBlank(req.getEmail())) {
                                String email = req.getEmail().trim();
                                if (!email.equalsIgnoreCase(tec.getEmail() != null ? tec.getEmail().trim() : "")) {
                                        tec.setEmailVerified(false);
                                }
                                tec.setEmail(email);
                        }
                        if (req.getTelefono() != null) {
                                String nuevoTel = req.getTelefono().trim();
                                if (!AccountVerificationService.normalizePhoneDigits(nuevoTel)
                                                .equals(AccountVerificationService.normalizePhoneDigits(tec.getTelefono()))) {
                                        tec.setPhoneVerified(false);
                                }
                                tec.setTelefono(nuevoTel);
                        }
                        if (req.getDireccion() != null) {
                                tec.setDireccion(req.getDireccion().trim());
                        }
                        if (!isBlank(req.getDistrito())) {
                                tec.setDistrito(resolverDistrito(req.getDistrito(), req.getCiudad()));
                        }
                        if (req.getAvatarUrl() != null && !req.getAvatarUrl().isBlank()) {
                                tec.setAvatarUrl(req.getAvatarUrl().trim());
                        }
                        if (!isBlank(req.getBio())) {
                                tec.setBio(req.getBio().trim());
                        }
                        if (req.getTarifaBase() != null) {
                                if (req.getTarifaBase() < 30 || req.getTarifaBase() > 50000) {
                                        throw new IllegalArgumentException("La tarifa referencial debe estar entre S/ 30 y S/ 50,000");
                                }
                                tec.setTarifaBase(req.getTarifaBase());
                        }
                        if (!isBlank(req.getHorario())) {
                                tec.setHorario(req.getHorario().trim());
                        }
                        if (req.getAniosExperiencia() != null) {
                                if (req.getAniosExperiencia() < 1 || req.getAniosExperiencia() > 50) {
                                        throw new IllegalArgumentException("Los años de experiencia deben estar entre 1 y 50");
                                }
                                tec.setAniosExperiencia(req.getAniosExperiencia());
                        }
                        if (req.getCoverageDistricts() != null && !req.getCoverageDistricts().isEmpty()) {
                                java.util.Set<com.servicehub.model.Distrito> set = new java.util.HashSet<>();
                                for (String dName : req.getCoverageDistricts()) {
                                        com.servicehub.model.Distrito d = resolverDistrito(dName, req.getCiudad());
                                        if (d != null) set.add(d);
                                }
                                if (tec.getDistrito() != null) {
                                        set.add(tec.getDistrito());
                                }
                                tec.setDistritosCobertura(set);
                        } else if (tec.getDistrito() != null) {
                                java.util.Set<com.servicehub.model.Distrito> set = tec.getDistritosCobertura() != null
                                                ? new java.util.HashSet<>(tec.getDistritosCobertura())
                                                : new java.util.HashSet<>();
                                set.add(tec.getDistrito());
                                tec.setDistritosCobertura(set);
                        }
                        if (req.getSpecialties() != null && !req.getSpecialties().isEmpty()) {
                                java.util.List<Especialidad> encontradas = new java.util.ArrayList<>();
                                for (String espName : req.getSpecialties()) {
                                        especialidadRepository.findByNombreIgnoreCase(espName.trim())
                                                        .ifPresent(encontradas::add);
                                }
                                if (!encontradas.isEmpty()) {
                                        tec.setEspecialidad(encontradas.get(0));
                                        java.util.Set<Especialidad> extras = new java.util.HashSet<>();
                                        for (int i = 1; i < encontradas.size(); i++) {
                                                extras.add(encontradas.get(i));
                                        }
                                        tec.setEspecialidadesAdicionales(extras);
                                }
                        }
                        tecnicoRepository.save(tec);
                }

                if (!isBlank(req.getPreferredLanguage())) {
                        usuario.setPreferredLanguage(validateStrictLanguage(req.getPreferredLanguage()));
                        usuarioRepository.save(usuario);
                }

                String newToken = jwtService.generateToken(usuario);
                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                Long tecnicoId = resolverTecnicoId(usuario);
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .token(newToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .emailVerified(resolverEmailVerified(usuario))
                                .phoneVerified(resolverPhoneVerified(usuario))
                                .preferredLanguage(resolveLanguage(usuario))
                                .build();
        }

        /** Actualiza y persiste el idioma preferido ('es' o 'en') en el perfil del usuario autenticado. */
        @Transactional
        public String actualizarIdiomaPreferido(String username, String preferredLanguage) {
                Usuario usuario = usuarioRepository.findByUsername(username)
                                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
                String normalized = validateStrictLanguage(preferredLanguage);
                usuario.setPreferredLanguage(normalized);
                usuarioRepository.save(usuario);
                return normalized;
        }

        private String normalizeOptionalLanguage(String raw) {
                if (raw == null || raw.isBlank()) {
                        return "es";
                }
                return validateStrictLanguage(raw);
        }

        private String validateStrictLanguage(String raw) {
                if (raw == null || raw.isBlank()) {
                        throw new IllegalArgumentException("El idioma preferido es obligatorio ('es' o 'en')");
                }
                String clean = raw.trim().toLowerCase(java.util.Locale.ROOT);
                if (!"es".equals(clean) && !"en".equals(clean)) {
                        throw new IllegalArgumentException("Idioma no soportado. Usa 'es' (Español) o 'en' (English)");
                }
                return clean;
        }

        private String resolveLanguage(Usuario usuario) {
                if (usuario == null || usuario.getPreferredLanguage() == null || usuario.getPreferredLanguage().isBlank()) {
                        return "es";
                }
                return usuario.getPreferredLanguage();
        }

        private Boolean resolverEmailVerified(Usuario usuario) {
                if (usuario.getCliente() != null) return usuario.getCliente().isEmailVerified();
                if (usuario.getTecnico() != null) return usuario.getTecnico().isEmailVerified();
                return true;
        }

        private Boolean resolverPhoneVerified(Usuario usuario) {
                if (usuario.getCliente() != null) return usuario.getCliente().isPhoneVerified();
                if (usuario.getTecnico() != null) return usuario.getTecnico().isPhoneVerified();
                return true;
        }

        private void validarFormatoPerfil(RegisterRequest req, boolean esTecnico) {
                String dni = req.getDni() != null ? req.getDni().trim() : "";
                if (!dni.matches("^\\d{8}$")) {
                        throw new IllegalArgumentException("El DNI debe tener exactamente 8 dígitos numéricos");
                }

                String nombre = req.getNombre() != null ? req.getNombre().trim() : "";
                if (!nombre.matches("^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\\s]{2,100}$")) {
                        throw new IllegalArgumentException("El nombre solo debe contener letras (mínimo 2 caracteres)");
                }

                if (req.getApellido() != null && !req.getApellido().isBlank()) {
                        String apellido = req.getApellido().trim();
                        if (!apellido.matches("^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\\s]{2,100}$")) {
                                throw new IllegalArgumentException("El apellido solo debe contener letras (mínimo 2 caracteres)");
                        }
                }

                String email = req.getEmail() != null ? req.getEmail().trim() : "";
                if (!email.matches("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
                        throw new IllegalArgumentException("El correo electrónico tiene un formato inválido");
                }

                if (req.getTelefono() != null && !req.getTelefono().isBlank()) {
                        String tel = req.getTelefono().trim();
                        if (!tel.matches("^(\\+51[\\s-]?)?\\d{3}[\\s-]?\\d{3}[\\s-]?\\d{3}$")) {
                                throw new IllegalArgumentException("El teléfono celular debe tener 9 dígitos válidos (opcionalmente con +51)");
                        }
                }

                if (esTecnico) {
                        if (req.getAniosExperiencia() != null && (req.getAniosExperiencia() < 1 || req.getAniosExperiencia() > 50)) {
                                throw new IllegalArgumentException("Los años de experiencia deben estar entre 1 y 50");
                        }
                        if (req.getTarifaBase() != null && (req.getTarifaBase() < 30 || req.getTarifaBase() > 50000)) {
                                throw new IllegalArgumentException("La tarifa base debe estar entre S/ 30 y S/ 50,000");
                        }
                }
        }

        private Long resolverTecnicoId(Usuario usuario) {
                if (usuario.getRol() == Rol.TECNICO && usuario.getTecnico() != null) {
                        return usuario.getTecnico().getId();
                }
                return null;
        }

        private String resolverNombreCompleto(Usuario usuario, Long tecnicoId) {
                if (usuario.getCliente() != null) {
                        return usuario.getCliente().getNombre() + " " + usuario.getCliente().getApellido();
                }
                if (usuario.getTecnico() != null) {
                        return usuario.getTecnico().getNombre() + " " + usuario.getTecnico().getApellido();
                }
                return usuario.getUsername();
        }
}
