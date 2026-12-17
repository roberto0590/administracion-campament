#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import pandas as pd
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils.dataframe import dataframe_to_rows

# Datos de movimientos financieros
finance_movements = [
    {"movementId": "711d37c1-2860-4a8b-8503-bb7e6758a266", "description": "Insumos de Cocina", "amount": 900, "commissionId": "b1cb6463-5f4f-4fd7-b6e3-21cfe2995e1e", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "b8083001-b99e-446a-acad-97a376b55889", "description": "Insumos de Limpieza", "amount": 50, "commissionId": "eab84c4e-e73a-4f56-af81-4e1c8c1ee99e", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "374df34e-069e-48b2-b492-56ce8932a8c4", "description": "Ofrenda Tallerista Hermano Samuel Heredia", "amount": 100, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "95a2902a-220e-4c74-ba57-43c07359ea45", "description": "Pago de Trasporte Bus", "amount": 450, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "49cbce98-8f32-42b8-99d0-16bc0f19089d", "description": "Botiquin", "amount": 25, "commissionId": "2ff251ba-4806-48bf-ba04-77dcf4c62dc6", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "424168db-dc9b-461c-b61d-454db7aec24b", "description": "Pago de Camisas", "amount": 260, "commissionId": "68b963d2-73b6-414e-b2d7-49bf7848a4ea", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "4b63153a-b862-4e6b-b171-e0bea23c0437", "description": "Premios Cabaa mas Ordenada, Premios a mejores capitanes, Premios a Cocineras.", "amount": 50, "commissionId": "2ff251ba-4806-48bf-ba04-77dcf4c62dc6", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "318363f1-fd60-4979-ad41-44c65e56a1e0", "description": "Gas y Lea", "amount": 21.8, "commissionId": "b1cb6463-5f4f-4fd7-b6e3-21cfe2995e1e", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "40c69b4c-145b-4745-b830-6831c4820997", "description": "Ofrenda Hermano Joel Fuentes", "amount": 250, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-12-05"},
    {"movementId": "3ac8aef0-fea0-4836-9d80-68d8b2dfe7dd", "description": "Pago de reserva del lugar", "amount": 500, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-08-14"},
    {"movementId": "b221dd27-0704-4d89-8354-175c0e192d14", "description": "Pago faltante lugar campamento", "amount": 1350, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "2c687443-9499-430e-adae-7ed9c23f6659", "description": "Cena Pre-Campa, Dia antes para subir las cosas para el campamento", "amount": 30, "commissionId": "2ff251ba-4806-48bf-ba04-77dcf4c62dc6", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "a609f276-d16a-45e3-8c69-dbd29816b9ee", "description": "Donacin Lugar de Campamento - David y Jesika se comprometieron a patrocinar el lugar del campa", "amount": 1850, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "INGRESO", "movementDate": "2026-08-02"},
    {"movementId": "28416a3d-bd20-4ef5-a140-b86fd95f8748", "description": "Premios para los equipos", "amount": 70, "commissionId": "a98e5c7d-16d5-42bc-8c07-d7659f35f964", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "a40e31ad-f0f8-4643-bce9-fa94f3ac89d6", "description": "Gastos de Papelera, impresin de devocionales", "amount": 26.25, "commissionId": "68b963d2-73b6-414e-b2d7-49bf7848a4ea", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "8781a63b-d7d2-43b5-8f4b-6f822d947897", "description": "Compra de Materiales para Juegos", "amount": 139.65, "commissionId": "a98e5c7d-16d5-42bc-8c07-d7659f35f964", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "7ac56265-460a-43ef-8d37-0b42acdd1cc6", "description": "Pago Transporte Camin", "amount": 275, "commissionId": "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "e4749101-28af-461d-a9b4-29ab43e51133", "description": "Encomienda Camisas", "amount": 10, "commissionId": "68b963d2-73b6-414e-b2d7-49bf7848a4ea", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "115ccdff-a5c9-41cd-aa6c-83237e32a86e", "description": "Refrigerios para Colaboradores, Lideres, Talleristas, Conferencistas.", "amount": 100, "commissionId": "b1cb6463-5f4f-4fd7-b6e3-21cfe2995e1e", "type": "EGRESO", "movementDate": "2026-10-09"},
    {"movementId": "56cc07ed-7b45-4e92-97ea-b6afd9cb0d37", "description": "Presupuesto Accesorios de Instrumentos (Cuerdas, bateras micrfonos, reparaciones de batera o Cajn)", "amount": 50, "commissionId": "216bfb5d-09d8-442e-adb1-cb10a8f4e6d8", "type": "EGRESO", "movementDate": "2026-10-09"}
]

# Datos de comisiones
commissions = {
    "b1cb6463-5f4f-4fd7-b6e3-21cfe2995e1e": "Comision de Cocina",
    "216bfb5d-09d8-442e-adb1-cb10a8f4e6d8": "Comision de Alabanza",
    "2ff251ba-4806-48bf-ba04-77dcf4c62dc6": "Comision de Logistica",
    "027085f1-e6cc-4d06-824b-179300a6aea1": "Comision de Talleres",
    "a98e5c7d-16d5-42bc-8c07-d7659f35f964": "Comision de Juegos",
    "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206": "Comision de Inscripciones y Finanzas",
    "eab84c4e-e73a-4f56-af81-4e1c8c1ee99e": "Comision de Orden y Limpieza",
    "88463bd0-0bea-4db0-ad9e-bf60ca7d14c8": "Comision de Patrocinio",
    "68b963d2-73b6-414e-b2d7-49bf7848a4ea": "Comisin de Publicidad y Papelera",
    "c0715057-7884-4db9-a147-6221ef31ee0b": "Comision de Sonido y Multimedia"
}

# Crear lista de datos procesados
data = []
total_egreso = 0
total_ingreso = 0

for movement in finance_movements:
    commission_name = commissions.get(movement["commissionId"], "Desconocida")
    data.append({
        "Fecha": movement["movementDate"],
        "Comisión": commission_name,
        "Descripción": movement["description"],
        "Tipo": movement["type"],
        "Monto": movement["amount"]
    })

    if movement["type"] == "EGRESO":
        total_egreso += movement["amount"]
    else:
        total_ingreso += movement["amount"]

# Crear DataFrame
df = pd.DataFrame(data)

# Ordenar por comisión y tipo
df = df.sort_values(by=["Comisión", "Tipo"], ascending=[True, False])

# Crear workbook
wb = Workbook()
ws = wb.active
ws.title = "Reporte de Presupuesto"

# Estilos
header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
header_font = Font(bold=True, color="FFFFFF", size=11)
total_fill = PatternFill(start_color="D3D3D3", end_color="D3D3D3", fill_type="solid")
total_font = Font(bold=True, size=11)
border = Border(
    left=Side(style='thin'),
    right=Side(style='thin'),
    top=Side(style='thin'),
    bottom=Side(style='thin')
)

# Agregar título
ws['A1'] = "REPORTE DE PRESUPUESTO DEL CAMPAMENTO"
ws['A1'].font = Font(bold=True, size=14)
ws.merge_cells('A1:E1')
ws['A1'].alignment = Alignment(horizontal='center', vertical='center')

# Agregar fecha
ws['A2'] = f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}"
ws['A2'].font = Font(italic=True, size=10)
ws.merge_cells('A2:E2')

# Agregar encabezados
row_num = 4
headers = ["Fecha", "Comisión", "Descripción", "Tipo", "Monto"]
for col_num, header in enumerate(headers, 1):
    cell = ws.cell(row=row_num, column=col_num)
    cell.value = header
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    cell.border = border

# Agregar datos
for row_num, row_data in enumerate(df.values, row_num + 1):
    for col_num, value in enumerate(row_data, 1):
        cell = ws.cell(row=row_num, column=col_num)
        cell.value = value
        cell.border = border
        if col_num == 5:  # Columna de monto
            cell.number_format = '$#,##0.00'
            cell.alignment = Alignment(horizontal='right')
        elif col_num == 1:  # Columna de fecha
            cell.alignment = Alignment(horizontal='center')
        else:
            cell.alignment = Alignment(horizontal='left', wrap_text=True)

# Agregar totales
row_num += 1
ws.cell(row=row_num, column=4).value = "TOTAL EGRESOS:"
ws.cell(row=row_num, column=4).font = total_font
ws.cell(row=row_num, column=4).fill = total_fill
ws.cell(row=row_num, column=4).border = border
ws.cell(row=row_num, column=4).alignment = Alignment(horizontal='right')

ws.cell(row=row_num, column=5).value = total_egreso
ws.cell(row=row_num, column=5).number_format = '$#,##0.00'
ws.cell(row=row_num, column=5).font = total_font
ws.cell(row=row_num, column=5).fill = total_fill
ws.cell(row=row_num, column=5).border = border
ws.cell(row=row_num, column=5).alignment = Alignment(horizontal='right')

row_num += 1
ws.cell(row=row_num, column=4).value = "TOTAL INGRESOS:"
ws.cell(row=row_num, column=4).font = total_font
ws.cell(row=row_num, column=4).fill = total_fill
ws.cell(row=row_num, column=4).border = border
ws.cell(row=row_num, column=4).alignment = Alignment(horizontal='right')

ws.cell(row=row_num, column=5).value = total_ingreso
ws.cell(row=row_num, column=5).number_format = '$#,##0.00'
ws.cell(row=row_num, column=5).font = total_font
ws.cell(row=row_num, column=5).fill = total_fill
ws.cell(row=row_num, column=5).border = border
ws.cell(row=row_num, column=5).alignment = Alignment(horizontal='right')

row_num += 1
ws.cell(row=row_num, column=4).value = "BALANCE:"
ws.cell(row=row_num, column=4).font = total_font
ws.cell(row=row_num, column=4).fill = PatternFill(start_color="FFC000", end_color="FFC000", fill_type="solid")
ws.cell(row=row_num, column=4).border = border
ws.cell(row=row_num, column=4).alignment = Alignment(horizontal='right')

ws.cell(row=row_num, column=5).value = total_ingreso - total_egreso
ws.cell(row=row_num, column=5).number_format = '$#,##0.00'
ws.cell(row=row_num, column=5).font = total_font
ws.cell(row=row_num, column=5).fill = PatternFill(start_color="FFC000", end_color="FFC000", fill_type="solid")
ws.cell(row=row_num, column=5).border = border
ws.cell(row=row_num, column=5).alignment = Alignment(horizontal='right')

# Crear hoja de resumen por comisión
ws_summary = wb.create_sheet("Resumen por Comisión")

# Agrupar por comisión
commission_summary = df[df['Tipo'] == 'EGRESO'].groupby('Comisión')['Monto'].sum().reset_index()
commission_summary.columns = ['Comisión', 'Total Gastos']
commission_summary = commission_summary.sort_values('Total Gastos', ascending=False)

# Agregar título a hoja de resumen
ws_summary['A1'] = "RESUMEN DE GASTOS POR COMISIÓN"
ws_summary['A1'].font = Font(bold=True, size=14)
ws_summary.merge_cells('A1:B1')
ws_summary['A1'].alignment = Alignment(horizontal='center', vertical='center')

# Encabezados
row_num = 3
for col_num, header in enumerate(['Comisión', 'Total Gastos'], 1):
    cell = ws_summary.cell(row=row_num, column=col_num)
    cell.value = header
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal='center', vertical='center')
    cell.border = border

# Datos del resumen
for row_num, row_data in enumerate(commission_summary.values, row_num + 1):
    for col_num, value in enumerate(row_data, 1):
        cell = ws_summary.cell(row=row_num, column=col_num)
        cell.value = value
        cell.border = border
        if col_num == 2:
            cell.number_format = '$#,##0.00'
            cell.alignment = Alignment(horizontal='right')
        else:
            cell.alignment = Alignment(horizontal='left', wrap_text=True)

# Total resumen
row_num += 1
ws_summary.cell(row=row_num, column=1).value = "TOTAL GENERAL"
ws_summary.cell(row=row_num, column=1).font = total_font
ws_summary.cell(row=row_num, column=1).fill = total_fill
ws_summary.cell(row=row_num, column=1).border = border

ws_summary.cell(row=row_num, column=2).value = commission_summary['Total Gastos'].sum()
ws_summary.cell(row=row_num, column=2).number_format = '$#,##0.00'
ws_summary.cell(row=row_num, column=2).font = total_font
ws_summary.cell(row=row_num, column=2).fill = total_fill
ws_summary.cell(row=row_num, column=2).border = border
ws_summary.cell(row=row_num, column=2).alignment = Alignment(horizontal='right')

# Ajustar ancho de columnas
ws.column_dimensions['A'].width = 12
ws.column_dimensions['B'].width = 30
ws.column_dimensions['C'].width = 50
ws.column_dimensions['D'].width = 10
ws.column_dimensions['E'].width = 12

ws_summary.column_dimensions['A'].width = 35
ws_summary.column_dimensions['B'].width = 15

# Guardar archivo
output_path = r"C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament\Reporte_Presupuesto_Campamento.xlsx"
wb.save(output_path)

print(f"✓ Reporte generado exitosamente en: {output_path}")
print(f"\nResumen Financiero:")
print(f"- Total Egresos: ${total_egreso:,.2f}")
print(f"- Total Ingresos: ${total_ingreso:,.2f}")
print(f"- Balance: ${total_ingreso - total_egreso:,.2f}")
print(f"\nTotal de registros procesados: {len(df)}")

