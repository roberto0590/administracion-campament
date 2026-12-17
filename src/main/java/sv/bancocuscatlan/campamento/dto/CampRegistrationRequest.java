package sv.bancocuscatlan.campamento.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.CampRegistrationStatus;
import sv.bancocuscatlan.campamento.model.ChurchOption;
import sv.bancocuscatlan.campamento.model.DiscoverySource;
import sv.bancocuscatlan.campamento.model.Gender;
import sv.bancocuscatlan.campamento.model.TShirtSize;

import java.time.LocalDate;

@Data
public class CampRegistrationRequest {

    @NotBlank(message = "El nombre completo es obligatorio")
    private String fullName;

    @NotNull(message = "La edad es obligatoria")
    @Min(value = 1, message = "La edad debe ser mayor que cero")
    @Max(value = 120, message = "La edad no es válida")
    private Integer age;

    @Email(message = "El correo no es válido")
    private String email;

    @NotNull(message = "El género es obligatorio")
    private Gender gender;

    @NotBlank(message = "El número de teléfono es obligatorio")
    private String phone;

    @NotBlank(message = "La dirección es obligatoria")
    private String address;

    @NotNull(message = "La iglesia es obligatoria")
    private ChurchOption church;

    private String otherChurchName;

    @NotNull(message = "Debe indicar cómo supo del campamento")
    private DiscoverySource discoverySource;

    private String otherDiscoverySource;

    @NotNull(message = "La talla de camisa es obligatoria")
    @JsonProperty("tShirtSize")
    private TShirtSize tShirtSize;

    private Boolean bringsTent;

    private String allergies;
    private String medications;

    @NotBlank(message = "El contacto de emergencia es obligatorio")
    private String emergencyContactName;

    @NotBlank(message = "El teléfono de emergencia es obligatorio")
    private String emergencyContactPhone;

    private CampRegistrationStatus status;
    private LocalDate registrationDate;
    private String commissionId;
}

