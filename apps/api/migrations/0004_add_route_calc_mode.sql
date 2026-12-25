-- Agregar modo de cálculo por ruta (MULTIPLY / DIVIDE) en borrador y publicado
ALTER TABLE exchange_routes ADD COLUMN calc_mode TEXT NOT NULL DEFAULT 'MULTIPLY';
ALTER TABLE exchange_routes ADD COLUMN published_calc_mode TEXT NOT NULL DEFAULT 'MULTIPLY';

UPDATE exchange_routes
SET calc_mode = 'DIVIDE', published_calc_mode = 'DIVIDE'
WHERE dest_code IN ('EC', 'US', 'PA', 'ES');
