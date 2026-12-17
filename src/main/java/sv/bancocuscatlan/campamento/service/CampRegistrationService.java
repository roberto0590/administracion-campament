package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.CampRegistrationRequest;
import sv.bancocuscatlan.campamento.dto.RegistrationStatusUpdateRequest;
import sv.bancocuscatlan.campamento.exception.ConflictException;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.CampRegistration;
import sv.bancocuscatlan.campamento.model.CampRegistrationStatus;
import sv.bancocuscatlan.campamento.model.ChurchOption;
import sv.bancocuscatlan.campamento.model.DiscoverySource;
import sv.bancocuscatlan.campamento.repository.CampRegistrationRepository;
import sv.bancocuscatlan.campamento.util.NormalizationUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CampRegistrationService {

    private final CampRegistrationRepository campRegistrationRepository;
    private final CommissionService commissionService;

    public List<CampRegistration> listAll() {
        return campRegistrationRepository.findAll();
    }

    public CampRegistration getById(String registrationId) {
        return findEntity(registrationId);
    }

    public CampRegistration create(CampRegistrationRequest request, String createdBy) {
        validateOtherFields(request);
        validateDuplicates(request, null);
        validateCommissionIfPresent(request.getCommissionId());
        CampRegistration registration = buildBaseEntity(request);
        registration.setRegistrationId(UUID.randomUUID().toString());
        registration.setStatus(request.getStatus() != null ? request.getStatus() : CampRegistrationStatus.PENDIENTE);
        registration.setRegistrationDate(request.getRegistrationDate() != null ? request.getRegistrationDate() : LocalDate.now());
        registration.setCommissionId(request.getCommissionId());
        registration.setCreatedBy(createdBy != null ? createdBy : "sistema");
        registration.setUpdatedBy(createdBy != null ? createdBy : "sistema");
        registration.setCreatedAt(Instant.now());
        registration.setUpdatedAt(Instant.now());
        return campRegistrationRepository.save(registration);
    }

    public CampRegistration createPublic(CampRegistrationRequest request) {
        validateOtherFields(request);
        validateDuplicates(request, null);
        CampRegistration registration = buildBaseEntity(request);
        registration.setRegistrationId(UUID.randomUUID().toString());
        registration.setStatus(CampRegistrationStatus.PENDIENTE);
        registration.setRegistrationDate(LocalDate.now());
        registration.setCommissionId(commissionService.resolveRegistrationCommissionId());
        registration.setCreatedBy("registro-público");
        registration.setUpdatedBy("registro-público");
        registration.setCreatedAt(Instant.now());
        registration.setUpdatedAt(Instant.now());
        return campRegistrationRepository.save(registration);
    }

    public CampRegistration update(String registrationId, CampRegistrationRequest request, String updatedBy) {
        CampRegistration existing = findEntity(registrationId);
        validateOtherFields(request);
        validateDuplicates(request, registrationId);
        validateCommissionIfPresent(request.getCommissionId());
        CampRegistration incoming = buildBaseEntity(request);
        existing.setFullName(incoming.getFullName());
        existing.setFullNameNormalized(incoming.getFullNameNormalized());
        existing.setAge(incoming.getAge());
        existing.setEmail(incoming.getEmail());
        existing.setEmailNormalized(incoming.getEmailNormalized());
        existing.setGender(incoming.getGender());
        existing.setPhone(incoming.getPhone());
        existing.setPhoneNormalized(incoming.getPhoneNormalized());
        existing.setAddress(incoming.getAddress());
        existing.setChurch(incoming.getChurch());
        existing.setOtherChurchName(incoming.getOtherChurchName());
        existing.setDiscoverySource(incoming.getDiscoverySource());
        existing.setOtherDiscoverySource(incoming.getOtherDiscoverySource());
        existing.setTShirtSize(incoming.getTShirtSize());
        existing.setBringsTent(incoming.getBringsTent());
        existing.setAllergies(incoming.getAllergies());
        existing.setMedications(incoming.getMedications());
        existing.setEmergencyContactName(incoming.getEmergencyContactName());
        existing.setEmergencyContactPhone(incoming.getEmergencyContactPhone());
        existing.setStatus(request.getStatus() != null ? request.getStatus() : existing.getStatus());
        existing.setRegistrationDate(request.getRegistrationDate() != null ? request.getRegistrationDate() : existing.getRegistrationDate());
        existing.setCommissionId(request.getCommissionId());
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return campRegistrationRepository.save(existing);
    }

    public CampRegistration updateStatus(String registrationId, RegistrationStatusUpdateRequest request, String updatedBy) {
        CampRegistration existing = findEntity(registrationId);
        existing.setStatus(request.getStatus());
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return campRegistrationRepository.save(existing);
    }

    public void delete(String registrationId) {
        findEntity(registrationId);
        campRegistrationRepository.delete(registrationId);
    }

    public CampRegistration findEntity(String registrationId) {
        return campRegistrationRepository.findById(registrationId)
                .orElseThrow(() -> new NotFoundException("Inscripción no encontrada: " + registrationId));
    }

    private CampRegistration buildBaseEntity(CampRegistrationRequest request) {
        return CampRegistration.builder()
                .fullName(request.getFullName().trim())
                .fullNameNormalized(NormalizationUtils.normalizeText(request.getFullName()))
                .age(request.getAge())
                .email(NormalizationUtils.hasText(request.getEmail()) ? request.getEmail().trim() : null)
                .emailNormalized(NormalizationUtils.hasText(request.getEmail()) ? NormalizationUtils.normalizeText(request.getEmail()) : null)
                .gender(request.getGender())
                .phone(request.getPhone().trim())
                .phoneNormalized(NormalizationUtils.normalizePhone(request.getPhone()))
                .address(request.getAddress().trim())
                .church(request.getChurch())
                .otherChurchName(NormalizationUtils.hasText(request.getOtherChurchName()) ? request.getOtherChurchName().trim() : null)
                .discoverySource(request.getDiscoverySource())
                .otherDiscoverySource(NormalizationUtils.hasText(request.getOtherDiscoverySource()) ? request.getOtherDiscoverySource().trim() : null)
                .tShirtSize(request.getTShirtSize())
                .bringsTent(Boolean.TRUE.equals(request.getBringsTent()))
                .allergies(request.getAllergies())
                .medications(request.getMedications())
                .emergencyContactName(request.getEmergencyContactName().trim())
                .emergencyContactPhone(request.getEmergencyContactPhone().trim())
                .build();
    }

    private void validateDuplicates(CampRegistrationRequest request, String currentId) {
        String normalizedName = NormalizationUtils.normalizeText(request.getFullName());
        String normalizedEmail = NormalizationUtils.hasText(request.getEmail()) ? NormalizationUtils.normalizeText(request.getEmail()) : null;
        String normalizedPhone = NormalizationUtils.normalizePhone(request.getPhone());
        campRegistrationRepository.findAll().forEach(existing -> {
            if (currentId != null && currentId.equals(existing.getRegistrationId())) return;
            if (normalizedName.equals(existing.getFullNameNormalized())) {
                throw new ConflictException("Ya existe un registro con ese nombre completo");
            }
            if (normalizedEmail != null && normalizedEmail.equals(existing.getEmailNormalized())) {
                throw new ConflictException("Ya existe un registro con ese correo electrónico");
            }
            if (normalizedPhone.equals(existing.getPhoneNormalized())) {
                throw new ConflictException("Ya existe un registro con ese número de teléfono");
            }
        });
    }

    private void validateOtherFields(CampRegistrationRequest request) {
        if (request.getChurch() == ChurchOption.OTRO && !NormalizationUtils.hasText(request.getOtherChurchName())) {
            throw new IllegalArgumentException("Debe especificar la iglesia cuando selecciona OTRO");
        }
        if (request.getDiscoverySource() == DiscoverySource.OTRO && !NormalizationUtils.hasText(request.getOtherDiscoverySource())) {
            throw new IllegalArgumentException("Debe especificar cómo supo del campamento cuando selecciona OTRO");
        }
    }

    private void validateCommissionIfPresent(String commissionId) {
        if (commissionId != null && !commissionId.isBlank()) {
            commissionService.findEntity(commissionId);
        }
    }
}

