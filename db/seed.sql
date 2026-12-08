-- Daisy demo seed. Runs after schema.sql (fresh tables), inside the same transaction.
--
-- Notes:
-- * CLIENT.GoogleID is NOT NULL UNIQUE, but Google IDs are only known after the first sign-in.
--   The seed stores 'pending:<email>'; the sign-in callback replaces it with the real Google ID.
-- * Every client owns a HUE_BRIDGE row with the same BridgeAddress (one physical demo bridge),
--   and each bridge has its own 5 LOAD rows. A scene's SCENE_LOAD rows therefore exist once per
--   client's loads; the app resolves a scene using only the rows on the signed-in client's bridge.
-- * NULL Color / Brightness on SCENE_LOAD = inherit from the load's LIGHT_GROUP.

INSERT INTO designer (GoogleID, Email, FirstName, LastName)
VALUES ('pending:jordan.park@example.com', 'jordan.park@example.com', 'Jordan', 'Park');

INSERT INTO client (GoogleID, Email, FirstName, LastName) VALUES
  ('pending:envn001@gmail.com',              'envn001@gmail.com',              'Eric',         'Nguyen'),
  ('pending:lnguyen1509@student.cccd.edu',   'lnguyen1509@student.cccd.edu',   'Eric',         'Nguyen'),
  ('pending:ychen98@student.cccd.edu',       'ychen98@student.cccd.edu',       'Yunting',      'Chen'),
  ('pending:jbryden1@student.cccd.edu',      'jbryden1@student.cccd.edu',      'Jackson',      'Bryden'),
  ('pending:lnguyen1573@student.cccd.edu',   'lnguyen1573@student.cccd.edu',   'Le Quynh Anh', 'Nguyen');

-- One bridge per client, all pointing at the shared demo bridge.
INSERT INTO hue_bridge (ClientID, BridgeAddress, ConnectionStatus, LastSyncDate)
SELECT ClientID, 'daisy-demo-01', 'Connected', now() FROM client;

-- 5 loads per bridge; HueDeviceID matches the light IDs in docs/demo/bridge-api.md.
INSERT INTO load (BridgeID, HueDeviceID, LoadName)
SELECT b.BridgeID, l.id, l.name
FROM hue_bridge b
CROSS JOIN (VALUES ('1', 'Pendant L'), ('2', 'Pendant R'), ('3', 'Cove 1'),
                   ('4', 'Cove 2'), ('5', 'Desk')) AS l (id, name);

INSERT INTO scene (DesignerID, SceneName, Description, IsDefault, IsLocked)
SELECT d.DesignerID, s.name, s.description, s.is_default, s.is_default
FROM designer d
CROSS JOIN (VALUES
  ('All On',         'Every light, full brightness',                    TRUE),
  ('All Off',        'Every light off',                                 TRUE),
  ('Evening Lounge', 'Warm amber pendants, soft coves, desk off.',      FALSE),
  ('Movie Night',    'Bias lighting behind the TV, everything else off.', FALSE),
  ('Dinner',         'Warm pendants over the table, coves and desk low.', FALSE),
  ('Focus',          'Full desk light with cool white pendants.',       FALSE)
) AS s (name, description, is_default);

-- Light groups (one row per scene, shared by every client's loads in that scene).
INSERT INTO light_group (SceneID, GroupName, GroupColor, GroupBrightness)
SELECT sc.SceneID, g.group_name, g.color, g.brightness
FROM (VALUES
  ('Evening Lounge', 'Pendants', '#F59E0B', 60),
  ('Evening Lounge', 'Coves',    '#FFF7E8', 30),
  ('Movie Night',    'TV glow',  '#FFF7E8', 15),
  ('Dinner',         'Ambient',  '#FFB46B', 80),
  ('Focus',          'Pendants', '#E8F0FF', 90)
) AS g (scene_name, group_name, color, brightness)
JOIN scene sc ON sc.SceneName = g.scene_name;

-- Scene loads. group_name NULL = standalone load; color/brightness NULL = inherit from the group.
CREATE TEMP TABLE seed_scene_load (scene_name TEXT, hue_id TEXT, group_name TEXT,
                                   color CHAR(7), brightness SMALLINT, is_on BOOLEAN) ON COMMIT DROP;
INSERT INTO seed_scene_load VALUES
  -- Evening Lounge: amber pendants at 60 % (group), coves at 30 % (group), desk off.
  ('Evening Lounge', '1', 'Pendants', NULL,      NULL, TRUE),
  ('Evening Lounge', '2', 'Pendants', NULL,      NULL, TRUE),
  ('Evening Lounge', '3', 'Coves',    NULL,      NULL, TRUE),
  ('Evening Lounge', '4', 'Coves',    NULL,      NULL, TRUE),
  ('Evening Lounge', '5', NULL,       NULL,      NULL, FALSE),
  -- Movie Night: Cove 1 at 15 % (group), Pendant R deep blue at 20 % (own values), rest off.
  ('Movie Night',    '1', NULL,       NULL,      NULL, FALSE),
  ('Movie Night',    '2', NULL,       '#3B5BDB', 20,   TRUE),
  ('Movie Night',    '3', 'TV glow',  NULL,      NULL, TRUE),
  ('Movie Night',    '4', NULL,       NULL,      NULL, FALSE),
  ('Movie Night',    '5', NULL,       NULL,      NULL, FALSE),
  -- Dinner: Ambient group #FFB46B 80 %; coves override brightness to 40 %; desk 70 % standalone.
  ('Dinner',         '1', 'Ambient',  NULL,      NULL, TRUE),
  ('Dinner',         '2', 'Ambient',  NULL,      NULL, TRUE),
  ('Dinner',         '3', 'Ambient',  NULL,      40,   TRUE),
  ('Dinner',         '4', 'Ambient',  NULL,      40,   TRUE),
  ('Dinner',         '5', NULL,       NULL,      70,   TRUE),
  -- Focus: desk 100 %, pendants cool white 90 % (group), coves off.
  ('Focus',          '1', 'Pendants', NULL,      NULL, TRUE),
  ('Focus',          '2', 'Pendants', NULL,      NULL, TRUE),
  ('Focus',          '3', NULL,       NULL,      NULL, FALSE),
  ('Focus',          '4', NULL,       NULL,      NULL, FALSE),
  ('Focus',          '5', NULL,       NULL,      100,  TRUE);

INSERT INTO scene_load (SceneID, LoadID, Color, Brightness, IsOn)
SELECT sc.SceneID, l.LoadID, s.color, s.brightness, s.is_on
FROM seed_scene_load s
JOIN scene sc ON sc.SceneName = s.scene_name
JOIN load l ON l.HueDeviceID = s.hue_id;

INSERT INTO light_group_load (SceneID, LoadID, GroupID)
SELECT sc.SceneID, l.LoadID, g.GroupID
FROM seed_scene_load s
JOIN scene sc ON sc.SceneName = s.scene_name
JOIN load l ON l.HueDeviceID = s.hue_id
JOIN light_group g ON g.SceneID = sc.SceneID AND g.GroupName = s.group_name;

-- Every scene (including All On / All Off) assigned to every client.
INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime)
SELECT sc.SceneID, c.ClientID, CASE WHEN sc.SceneName = 'Movie Night' THEN 30 ELSE 2 END
FROM scene sc CROSS JOIN client c;
