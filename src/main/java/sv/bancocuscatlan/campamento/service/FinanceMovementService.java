package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.FinanceMovementRequest;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.FinanceMovement;
import sv.bancocuscatlan.campamento.repository.FinanceMovementRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FinanceMovementService {

    private final FinanceMovementRepository financeMovementRepository;
    private final CommissionService commissionService;

    public List<FinanceMovement> listAll() {
        return financeMovementRepository.findAll();
    }

    public FinanceMovement getById(String movementId) {
        return findEntity(movementId);
    }

    public FinanceMovement create(FinanceMovementRequest request, String createdByUserId, String createdByUsername) {
        validateCommission(request.getCommissionId());
        FinanceMovement movement = FinanceMovement.builder()
                .movementId(UUID.randomUUID().toString())
                .type(request.getType())
                .subtype(request.getSubtype())
                .registrationId(request.getRegistrationId())
                .amount(request.getAmount())
                .movementDate(request.getMovementDate())
                .description(request.getDescription().trim())
                .commissionId(request.getCommissionId())
                .donorName(Boolean.TRUE.equals(request.getAnonymousDonation()) ? "Anónima" : request.getDonorName())
                .anonymousDonation(Boolean.TRUE.equals(request.getAnonymousDonation()))
                .reference(request.getReference())
                .createdByUserId(createdByUserId)
                .createdBy(createdByUsername != null ? createdByUsername : "sistema")
                .updatedBy(createdByUsername != null ? createdByUsername : "sistema")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return financeMovementRepository.save(movement);
    }

    public FinanceMovement update(String movementId, FinanceMovementRequest request, String updatedByUsername) {
        FinanceMovement existing = findEntity(movementId);
        validateCommission(request.getCommissionId());
        existing.setType(request.getType());
        existing.setSubtype(request.getSubtype());
        existing.setRegistrationId(request.getRegistrationId());
        existing.setAmount(request.getAmount());
        existing.setMovementDate(request.getMovementDate());
        existing.setDescription(request.getDescription().trim());
        existing.setCommissionId(request.getCommissionId());
        existing.setDonorName(Boolean.TRUE.equals(request.getAnonymousDonation()) ? "Anónima" : request.getDonorName());
        existing.setAnonymousDonation(Boolean.TRUE.equals(request.getAnonymousDonation()));
        existing.setReference(request.getReference());
        existing.setUpdatedBy(updatedByUsername != null ? updatedByUsername : "sistema");
        existing.setUpdatedAt(Instant.now());
        return financeMovementRepository.save(existing);
    }

    public void delete(String movementId) {
        findEntity(movementId);
        financeMovementRepository.delete(movementId);
    }

    public FinanceMovement findEntity(String movementId) {
        return financeMovementRepository.findById(movementId)
                .orElseThrow(() -> new NotFoundException("Movimiento no encontrado: " + movementId));
    }

    private void validateCommission(String commissionId) {
        if (commissionId != null && !commissionId.isBlank()) {
            commissionService.findEntity(commissionId);
        }
    }
}

