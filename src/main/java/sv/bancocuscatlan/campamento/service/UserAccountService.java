package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.UpdateUserRequest;
import sv.bancocuscatlan.campamento.dto.UserAccountResponse;
import sv.bancocuscatlan.campamento.exception.ConflictException;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.UserAccount;
import sv.bancocuscatlan.campamento.repository.UserAccountRepository;
import sv.bancocuscatlan.campamento.util.NormalizationUtils;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class UserAccountService {

    private final UserAccountRepository userAccountRepository;
    private final PasswordService passwordService;

    public List<UserAccountResponse> listAll() {
        return userAccountRepository.findAll().stream().map(UserAccountResponse::from).toList();
    }

    public UserAccountResponse getById(String userId) {
        return UserAccountResponse.from(findEntity(userId));
    }

    public UserAccountResponse update(String userId, UpdateUserRequest request, String updatedByUsername) {
        UserAccount existing = findEntity(userId);
        if (NormalizationUtils.hasText(request.getEmail())) {
            String normalizedEmail = NormalizationUtils.normalizeText(request.getEmail());
            userAccountRepository.findByEmailNormalized(normalizedEmail)
                    .filter(u -> !u.getUserId().equals(userId))
                    .ifPresent(u -> { throw new ConflictException("Ya existe un usuario con ese correo"); });
            existing.setEmail(request.getEmail().trim());
            existing.setEmailNormalized(normalizedEmail);
        }
        if (NormalizationUtils.hasText(request.getFullName())) {
            existing.setFullName(request.getFullName().trim());
        }
        if (NormalizationUtils.hasText(request.getPassword())) {
            if (request.getPassword().trim().length() < 8) {
                throw new IllegalArgumentException("La contraseña debe tener al menos 8 caracteres");
            }
            existing.setPasswordHash(passwordService.hash(request.getPassword().trim()));
        }
        if (request.getRole() != null) {
            existing.setRole(request.getRole());
        }
        if (request.getActive() != null) {
            existing.setActive(request.getActive());
        }
        existing.setUpdatedBy(updatedByUsername != null ? updatedByUsername : "sistema");
        existing.setUpdatedAt(Instant.now());
        return UserAccountResponse.from(userAccountRepository.save(existing));
    }

    public void delete(String userId) {
        findEntity(userId);
        userAccountRepository.delete(userId);
    }

    public UserAccount findEntity(String userId) {
        return userAccountRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("Usuario no encontrado: " + userId));
    }
}

