-- Esquema MySQL derivado del modelo de contenido UWE (sección 4 de la documentación).
-- Ejecutar con `npm run db:reset`, que crea la base, estas tablas y los datos de ejemplo.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS detalle_venta, venta, traspaso, stock, variante, prenda, categoria, ubicacion, usuario;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE usuario (
  idUsuario   INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(80)  NOT NULL,
  usuario     VARCHAR(40)  NOT NULL UNIQUE,
  contrasena  VARCHAR(100) NOT NULL COMMENT 'hash bcrypt (RNF01)',
  rol         VARCHAR(20)  NOT NULL DEFAULT 'dueno'
) ENGINE=InnoDB;

CREATE TABLE categoria (
  idCategoria INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE prenda (
  idPrenda     INT AUTO_INCREMENT PRIMARY KEY,
  codigo       VARCHAR(20)   NOT NULL UNIQUE,
  nombre       VARCHAR(80)   NOT NULL,
  descripcion  VARCHAR(500)  NOT NULL DEFAULT '',
  idCategoria  INT           NOT NULL,
  precioCompra DECIMAL(10,2) NOT NULL,
  precioVenta  DECIMAL(10,2) NOT NULL,
  imagen       VARCHAR(255)  NULL,
  activo       TINYINT(1)    NOT NULL DEFAULT 1,
  CONSTRAINT fk_prenda_categoria FOREIGN KEY (idCategoria) REFERENCES categoria (idCategoria),
  CONSTRAINT ck_prenda_precios CHECK (precioCompra >= 0 AND precioVenta >= 0)
) ENGINE=InnoDB;

CREATE TABLE variante (
  idVariante INT AUTO_INCREMENT PRIMARY KEY,
  idPrenda   INT         NOT NULL,
  talla      VARCHAR(10) NOT NULL,
  color      VARCHAR(30) NOT NULL,
  CONSTRAINT fk_variante_prenda FOREIGN KEY (idPrenda) REFERENCES prenda (idPrenda) ON DELETE CASCADE,
  CONSTRAINT uq_variante UNIQUE (idPrenda, talla, color)
) ENGINE=InnoDB;

-- tipo distingue las tiendas (venden) del almacén (solo guarda y distribuye)
CREATE TABLE ubicacion (
  idUbicacion INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(60)  NOT NULL,
  direccion   VARCHAR(120) NOT NULL DEFAULT '',
  tipo        ENUM('tienda', 'almacen') NOT NULL
) ENGINE=InnoDB;

CREATE TABLE stock (
  idStock     INT AUTO_INCREMENT PRIMARY KEY,
  idVariante  INT          NOT NULL,
  idUbicacion INT          NOT NULL,
  cantidad    INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_stock_variante FOREIGN KEY (idVariante) REFERENCES variante (idVariante) ON DELETE CASCADE,
  CONSTRAINT fk_stock_ubicacion FOREIGN KEY (idUbicacion) REFERENCES ubicacion (idUbicacion),
  CONSTRAINT uq_stock UNIQUE (idVariante, idUbicacion)
) ENGINE=InnoDB;

CREATE TABLE traspaso (
  idTraspaso INT AUTO_INCREMENT PRIMARY KEY,
  idVariante INT          NOT NULL,
  idOrigen   INT          NOT NULL,
  idDestino  INT          NOT NULL,
  cantidad   INT UNSIGNED NOT NULL,
  fecha      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_traspaso_variante FOREIGN KEY (idVariante) REFERENCES variante (idVariante),
  CONSTRAINT fk_traspaso_origen FOREIGN KEY (idOrigen) REFERENCES ubicacion (idUbicacion),
  CONSTRAINT fk_traspaso_destino FOREIGN KEY (idDestino) REFERENCES ubicacion (idUbicacion),
  CONSTRAINT ck_traspaso CHECK (idOrigen <> idDestino AND cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE venta (
  idVenta     INT AUTO_INCREMENT PRIMARY KEY,
  idUbicacion INT           NOT NULL,
  idUsuario   INT           NOT NULL,
  fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total       DECIMAL(10,2) NOT NULL,
  estado      ENUM('vigente', 'anulada') NOT NULL DEFAULT 'vigente',
  CONSTRAINT fk_venta_ubicacion FOREIGN KEY (idUbicacion) REFERENCES ubicacion (idUbicacion),
  CONSTRAINT fk_venta_usuario FOREIGN KEY (idUsuario) REFERENCES usuario (idUsuario),
  INDEX ix_venta_fecha (fecha)
) ENGINE=InnoDB;

CREATE TABLE detalle_venta (
  idDetalle      INT AUTO_INCREMENT PRIMARY KEY,
  idVenta        INT           NOT NULL,
  idVariante     INT           NOT NULL,
  cantidad       INT UNSIGNED  NOT NULL,
  precioUnitario DECIMAL(10,2) NOT NULL,
  subtotal       DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_detalle_venta FOREIGN KEY (idVenta) REFERENCES venta (idVenta) ON DELETE CASCADE,
  CONSTRAINT fk_detalle_variante FOREIGN KEY (idVariante) REFERENCES variante (idVariante),
  CONSTRAINT ck_detalle CHECK (cantidad > 0)
) ENGINE=InnoDB;
