package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.CommissionRequest;
import sv.bancocuscatlan.campamento.dto.CommissionSummaryResponse;
import sv.bancocuscatlan.campamento.exception.ConflictException;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.CampCommission;
import sv.bancocuscatlan.campamento.model.FinanceMovement;
import sv.bancocuscatlan.campamento.model.FinanceMovementType;
import sv.bancocuscatlan.campamento.repository.CampCommissionRepository;
import sv.bancocuscatlan.campamento.repository.FinanceMovementRepository;
import sv.bancocuscatlan.campamento.util.NormalizationUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CommissionService {

    public static final List<String> DEFAULT_COMMISSIONS = List.of(
            "Comision de Alabanza",
            "Comision de Sonido y Multimedia",
            "Comision de Juegos",
            "Comision de Logistica",
            "Comision de Talleres",
            "Comision de Cocina",
            "Comision de Orden y Limpieza",
            "Comision de Patrocinio",
            "Comision de Inscripciones y Finanzas",
            "Comision de Publicidad"
    );

    private static final String REGISTRATION_COMMISSION_NAME = "Comision de Inscripciones y Finanzas";

    private final CampCommissionRepository commissionRepository;
    private final FinanceMovementRepository financeMovementRepository;

    public List<CommissionSummaryResponse> listAll() {
        return commissionRepository.findAll().stream().map(this::toSummary).toList();
    }

    public CommissionSummaryResponse getById(String commissionId) {
        return toSummary(findEntity(commissionId));
    }

    public CommissionSummaryResponse create(CommissionRequest request, String createdBy) {
        String normalizedName = NormalizationUtils.normalizeText(request.getName());
        commissionRepository.findByNormalizedName(normalizedName)
                .ifPresent(e -> { throw new ConflictException("Ya existe una comisión con ese nombre"); });
        CampCommission commission = CampCommission.builder()
                .commissionId(UUID.randomUUID().toString())
                .name(request.getName().trim())
                .normalizedName(normalizedName)
                .budget(request.getBudget())
                .responsibleName(request.getResponsibleName().trim())
                .members(request.getMembers() != null ? new ArrayList<>(request.getMembers()) : new ArrayList<>())
                .description(request.getDescription())
                .active(request.getActive() != null ? request.getActive() : Boolean.TRUE)
                .createdBy(createdBy != null ? createdBy : "sistema")
                .updatedBy(createdBy != null ? createdBy : "sistema")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return toSummary(commissionRepository.save(commission));
    }

    public CommissionSummaryResponse update(String commissionId, CommissionRequest request, String updatedBy) {
        CampCommission existing = findEntity(commissionId);
        String normalizedName = NormalizationUtils.normalizeText(request.getName());
        commissionRepository.findByNormalizedName(normalizedName)
                .filter(other -> !other.getCommissionId().equals(commissionId))
                .ifPresent(other -> { throw new ConflictException("Ya existe una comisión con ese nombre"); });
        existing.setName(request.getName().trim());
        existing.setNormalizedName(normalizedName);
        existing.setBudget(request.getBudget());
        existing.setResponsibleName(request.getResponsibleName().trim());
        existing.setMembers(request.getMembers() != null ? new ArrayList<>(request.getMembers()) : new ArrayList<>());
        existing.setDescription(request.getDescription());
        existing.setActive(request.getActive() != null ? request.getActive() : Boolean.TRUE);
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return toSummary(commissionRepository.save(existing));
    }

    public void delete(String commissionId) {
        findEntity(commissionId);
        commissionRepository.delete(commissionId);
    }

    public CampCommission findEntity(String commissionId) {
        return commissionRepository.findById(commissionId)
                .orElseThrow(() -> new NotFoundException("Comisión no encontrada: " + commissionId));
    }

    public String resolveRegistrationCommissionId() {
        String normalized = NormalizationUtils.normalizeText(REGISTRATION_COMMISSION_NAME);
        return commissionRepository.findByNormalizedName(normalized)
                .map(CampCommission::getCommissionId)
                .orElseGet(() -> commissionRepository.save(CampCommission.builder()
                        .commissionId(UUID.randomUUID().toString())
                        .name(REGISTRATION_COMMISSION_NAME)
                        .normalizedName(normalized)
                        .budget(BigDecimal.ZERO)
                        .responsibleName("Pendiente")
                        .members(new ArrayList<>())
                        .description("Comisión por defecto para inscripciones públicas")
                        .active(true)
                        .createdBy("sistema")
                        .updatedBy("sistema")
                        .createdAt(Instant.now())
                        .updatedAt(Instant.now())
                        .build()).getCommissionId());
    }

    public List<CommissionSummaryResponse> seedDefaultsIfMissing() {
        for (String defaultName : DEFAULT_COMMISSIONS) {
            String normalized = NormalizationUtils.normalizeText(defaultName);
            if (commissionRepository.findByNormalizedName(normalized).isEmpty()) {
                commissionRepository.save(CampCommission.builder()
                        .commissionId(UUID.randomUUID().toString())
                        .name(defaultName)
                        .normalizedName(normalized)
                        .budget(BigDecimal.ZERO)
                        .responsibleName("Pendiente")
                        .members(new ArrayList<>())
                        .description("Comisión generada por catálogo base")
                        .active(true)
                        .createdBy("sistema")
                        .updatedBy("sistema")
                        .createdAt(Instant.now())
                        .updatedAt(Instant.now())
                        .build());
            }
        }
        return listAll();
    }

    private CommissionSummaryResponse toSummary(CampCommission commission) {
        List<FinanceMovement> movements = financeMovementRepository.findAll().stream()
                .filter(m -> commission.getCommissionId().equals(m.getCommissionId()))
                .toList();
        BigDecimal totalIncome = movements.stream()
                .filter(m -> m.getType() == FinanceMovementType.INGRESO)
                .map(FinanceMovement::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalExpenses = movements.stream()
                .filter(m -> m.getType() == FinanceMovementType.EGRESO)
                .map(FinanceMovement::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal remainingBudget = (commission.getBudget() != null ? commission.getBudget() : BigDecimal.ZERO)
                .subtract(totalExpenses);
        return CommissionSummaryResponse.builder()
                .commissionId(commission.getCommissionId())
                .name(commission.getName())
                .budget(commission.getBudget())
                .responsibleName(commission.getResponsibleName())
                .members(commission.getMembers())
                .description(commission.getDescription())
                .active(commission.getActive())
                .totalIncome(totalIncome)
                .totalExpenses(totalExpenses)
                .remainingBudget(remainingBudget)
                .createdBy(commission.getCreatedBy())
                .updatedBy(commission.getUpdatedBy())
                .createdAt(commission.getCreatedAt())
                .updatedAt(commission.getUpdatedAt())
                .build();
    }
}

