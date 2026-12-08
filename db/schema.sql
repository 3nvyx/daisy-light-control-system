-- Daisy Light Control System: physical schema (PostgreSQL).
-- Source of truth: Detailed Design, section 2 (Database Dictionary).
-- `npm run db:setup` drops and recreates these 10 tables in one transaction, then seeds them.
-- Unquoted identifiers, so PostgreSQL folds them to lowercase (designer.designerid, ...).

DROP TABLE IF EXISTS light_group_load, scene_load, load, hue_bridge, light_group,
  scene_assignment_removed, scene_assignment, scene, client, designer CASCADE;

-- 2.1 DESIGNER
CREATE TABLE designer (
  DesignerID          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  GoogleID            VARCHAR(255)  NOT NULL UNIQUE,
  Email               VARCHAR(254)  NOT NULL UNIQUE CHECK (Email = lower(Email)),
  FirstName           VARCHAR(50)   NOT NULL CHECK (length(FirstName) >= 1),
  MiddleName          VARCHAR(50),
  LastName            VARCHAR(50)   NOT NULL CHECK (length(LastName) >= 1),
  Avatar              VARCHAR(2048) CHECK (Avatar LIKE 'https://%'),
  AccountCreationDate TIMESTAMPTZ   NOT NULL DEFAULT now(),
  LastLoginDate       TIMESTAMPTZ   CHECK (LastLoginDate >= AccountCreationDate)
);

-- 2.2 CLIENT
CREATE TABLE client (
  ClientID            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  GoogleID            VARCHAR(255)  NOT NULL UNIQUE,
  Email               VARCHAR(254)  NOT NULL UNIQUE CHECK (Email = lower(Email)),
  FirstName           VARCHAR(50)   NOT NULL CHECK (length(FirstName) >= 1),
  MiddleName          VARCHAR(50),
  LastName            VARCHAR(50)   NOT NULL CHECK (length(LastName) >= 1),
  Avatar              VARCHAR(2048) CHECK (Avatar LIKE 'https://%'),
  AccountCreationDate TIMESTAMPTZ   NOT NULL DEFAULT now(),
  LastLoginDate       TIMESTAMPTZ   CHECK (LastLoginDate >= AccountCreationDate)
);

-- 2.3 SCENE
CREATE TABLE scene (
  SceneID          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  DesignerID       INT          NOT NULL REFERENCES designer (DesignerID) ON DELETE CASCADE,
  SceneName        VARCHAR(100) NOT NULL CHECK (btrim(SceneName) <> ''),
  Description      VARCHAR(500),
  IsDefault        BOOLEAN      NOT NULL DEFAULT FALSE,
  IsLocked         BOOLEAN      NOT NULL DEFAULT FALSE,
  CreatedDate      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  LastModifiedDate TIMESTAMPTZ  NOT NULL DEFAULT now() CHECK (LastModifiedDate >= CreatedDate),
  PreviousVersion  JSONB,
  UNIQUE (DesignerID, SceneName)
);
-- Names are unique per designer ignoring case and outer spaces, as the designer app checks them.
CREATE UNIQUE INDEX scene_designer_name_ci ON scene (DesignerID, lower(btrim(SceneName)));

-- 2.4 SCENE_ASSIGNMENT (Scene 'assigned to' Client, M:N)
CREATE TABLE scene_assignment (
  SceneID        INT         NOT NULL REFERENCES scene (SceneID) ON DELETE CASCADE,
  ClientID       INT         NOT NULL REFERENCES client (ClientID) ON DELETE CASCADE,
  AssignedDate   TIMESTAMPTZ NOT NULL DEFAULT now(),
  TransitionTime SMALLINT    NOT NULL DEFAULT 2 CHECK (TransitionTime BETWEEN 0 AND 600),
  IsFavorite     BOOLEAN     NOT NULL DEFAULT FALSE,
  PRIMARY KEY (SceneID, ClientID)
);
CREATE INDEX ix_scene_assignment_client ON scene_assignment (ClientID);

-- 2.4a SCENE_ASSIGNMENT_REMOVED (an assignment the designer took away, kept so re-assigning restores it)
-- Not in the Detailed Design's dictionary yet. When a designer unassigns a scene, the client's own settings for it
-- (transition time, favourite) move here; assigning the same scene to that client again brings them back.
-- Nothing reads this table to decide what a client sees: scene_assignment alone does.
CREATE TABLE scene_assignment_removed (
  SceneID        INT         NOT NULL REFERENCES scene (SceneID) ON DELETE CASCADE,
  ClientID       INT         NOT NULL REFERENCES client (ClientID) ON DELETE CASCADE,
  TransitionTime SMALLINT    NOT NULL CHECK (TransitionTime BETWEEN 0 AND 600),
  IsFavorite     BOOLEAN     NOT NULL,
  RemovedDate    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (SceneID, ClientID)
);

-- 2.5 LIGHT_GROUP
CREATE TABLE light_group (
  GroupID         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  SceneID         INT          NOT NULL REFERENCES scene (SceneID) ON DELETE CASCADE,
  GroupName       VARCHAR(100) NOT NULL CHECK (length(GroupName) >= 1),
  GroupColor      CHAR(7)      NOT NULL DEFAULT '#FFF7E8' CHECK (GroupColor ~ '^#[0-9A-Fa-f]{6}$'),
  GroupBrightness SMALLINT     NOT NULL DEFAULT 100 CHECK (GroupBrightness BETWEEN 0 AND 100),
  UNIQUE (SceneID, GroupName),
  UNIQUE (GroupID, SceneID)
);

-- 2.9 HUE_BRIDGE (Client 'owns' Hue Bridge, 1:1)
CREATE TABLE hue_bridge (
  BridgeID         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ClientID         INT          NOT NULL UNIQUE REFERENCES client (ClientID) ON DELETE CASCADE,
  BridgeAddress    VARCHAR(255) NOT NULL CHECK (btrim(BridgeAddress) <> ''),
  BridgeName       VARCHAR(100),   -- shown to the designer; falls back to BridgeAddress
  ConnectionStatus VARCHAR(20)  NOT NULL DEFAULT 'Connecting'
                   CHECK (ConnectionStatus IN ('Connecting', 'Connected', 'Unreachable')),
  LastErrorMessage VARCHAR(500),
  LastSyncDate     TIMESTAMPTZ,
  HueAppKey        VARCHAR(64)
);

-- 2.8 LOAD
CREATE TABLE load (
  LoadID      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  BridgeID    INT          NOT NULL REFERENCES hue_bridge (BridgeID) ON DELETE CASCADE,
  HueDeviceID VARCHAR(64)  NOT NULL,
  LoadName    VARCHAR(100) NOT NULL CHECK (length(LoadName) >= 1),
  UNIQUE (BridgeID, HueDeviceID)
);

-- 2.6 SCENE_LOAD (Scene 'includes' Load, M:N). NULL Color/Brightness = inherit from the group.
CREATE TABLE scene_load (
  SceneID    INT      NOT NULL REFERENCES scene (SceneID) ON DELETE CASCADE,
  LoadID     INT      NOT NULL REFERENCES load (LoadID) ON DELETE CASCADE,
  Color      CHAR(7)  CHECK (Color ~ '^#[0-9A-Fa-f]{6}$'),
  Brightness SMALLINT CHECK (Brightness BETWEEN 0 AND 100),
  IsOn       BOOLEAN  NOT NULL DEFAULT TRUE,
  PRIMARY KEY (SceneID, LoadID)
);
CREATE INDEX ix_scene_load_load ON scene_load (LoadID);

-- 2.7 LIGHT_GROUP_LOAD (Light Group 'groups' Load). PK = SCENE_LOAD key: one group per load per scene.
CREATE TABLE light_group_load (
  SceneID INT NOT NULL,
  LoadID  INT NOT NULL,
  GroupID INT NOT NULL,
  PRIMARY KEY (SceneID, LoadID),
  FOREIGN KEY (GroupID, SceneID) REFERENCES light_group (GroupID, SceneID) ON DELETE CASCADE,
  FOREIGN KEY (SceneID, LoadID) REFERENCES scene_load (SceneID, LoadID) ON DELETE CASCADE
);
CREATE INDEX ix_light_group_load_group ON light_group_load (GroupID, SceneID);
