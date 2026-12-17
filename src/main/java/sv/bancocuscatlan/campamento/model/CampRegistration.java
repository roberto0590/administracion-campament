package sv.bancocuscatlan.campamento.model;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CampRegistration {

    private String registrationId;
    private String fullName;
    private String fullNameNormalized;
    private Integer age;
    private String email;
    private String emailNormalized;
    private Gender gender;
    private String phone;
    private String phoneNormalized;
    private String address;
    private ChurchOption church;
    private String otherChurchName;
    private DiscoverySource discoverySource;
    private String otherDiscoverySource;
    @JsonProperty("tShirtSize")
    @JsonAlias("tshirtSize")
    private TShirtSize tShirtSize;
    private Boolean bringsTent;
    private String allergies;
    private String medications;
    private String emergencyContactName;
    private String emergencyContactPhone;
    private CampRegistrationStatus status;
    private LocalDate registrationDate;
    private String commissionId;
    private String createdBy;    // username de quien creó el registro
    private String updatedBy;    // username de quien modificó por última vez
    private Instant createdAt;
    private Instant updatedAt;
}

