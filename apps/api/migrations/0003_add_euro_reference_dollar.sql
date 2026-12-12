-- Agregar soporte para Euro BCV en Dólares de Referencia (Venezuela)
ALTER TABLE reference_dollars ADD COLUMN euro_rate REAL NOT NULL DEFAULT 0;
ALTER TABLE reference_dollars ADD COLUMN euro_source TEXT NOT NULL DEFAULT '';
UPDATE reference_dollars SET euro_rate = 1017.33, euro_source = 'Euro BCV' WHERE country_code = 'VE';
