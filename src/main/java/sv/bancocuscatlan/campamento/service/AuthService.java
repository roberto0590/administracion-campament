package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.AuthResponse;
import sv.bancocuscatlan.campamento.dto.LoginRequest;
import sv.bancocuscatlan.campamento.dto.RegisterUserRequest;
import sv.bancocuscatlan.campamento.dto.UserAccountResponse;
import sv.bancocuscatlan.campamento.exception.ConflictException;
import sv.bancocuscatlan.campamento.model.UserAccount;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.repository.UserAccountRepository;
import sv.bancocuscatlan.campamento.util.NormalizationUtils;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserAccountRepository userAccountRepository;
    private final PasswordService passwordService;
    private final JwtService jwtService;

    public AuthResponse register(RegisterUserRequest request, String registeredByUsername) {
        String usernameNormalized = NormalizationUtils.normalizeText(request.getUsername());
        String emailNormalized = NormalizationUtils.normalizeText(request.getEmail());

        userAccountRepository.findByUsernameNormalized(usernameNormalized)
                .ifPresent(u -> { throw new ConflictException("Ya existe un usuario con ese nombre de usuario"); });
        userAccountRepository.findByEmailNormalized(emailNormalized)
                .ifPresent(u -> { throw new ConflictException("Ya existe un usuario con ese correo electrónico"); });

        UserRole role = request.getRole() != null ? request.getRole() : defaultRole();
        String createdBy = registeredByUsername != null ? registeredByUsername : "sistema";
        UserAccount user = UserAccount.builder()
                .userId(UUID.randomUUID().toString())
                .username(request.getUsername().trim())
                .usernameNormalized(usernameNormalized)
                .fullName(request.getFullName().trim())
                .email(request.getEmail().trim())
                .emailNormalized(emailNormalized)
                .passwordHash(passwordService.hash(request.getPassword().trim()))
                .role(role)
                .active(true)
                .createdBy(createdBy)
                .updatedBy(createdBy)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        UserAccount saved = userAccountRepository.save(user);
        return buildAuthResponse(saved);
    }

    public AuthResponse login(LoginRequest request) {
        String normalized = NormalizationUtils.normalizeText(request.getUsernameOrEmail());
        UserAccount user = userAccountRepository.findByUsernameOrEmailNormalized(normalized)
                .orElseThrow(() -> new IllegalArgumentException("Credenciales inválidas"));
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new IllegalArgumentException("El usuario está inactivo");
        }
        if (!passwordService.matches(request.getPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Credenciales inválidas");
        }
        user.setLastLoginAt(Instant.now());
        userAccountRepository.save(user);
        return buildAuthResponse(user);
    }

    private UserRole defaultRole() {
        return userAccountRepository.findAll().isEmpty() ? UserRole.ADMIN : UserRole.REGISTRAR;
    }

    private AuthResponse buildAuthResponse(UserAccount user) {
        return AuthResponse.builder()
                .token(jwtService.generateToken(user))
                .tokenType("Bearer")
                .expiresAt(jwtService.getExpirationInstant())
                .user(UserAccountResponse.from(user))
                .build();
    }
}

