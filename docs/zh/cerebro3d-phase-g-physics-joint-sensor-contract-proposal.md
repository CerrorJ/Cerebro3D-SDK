# Cerebro3D-SDK G1.4 Physics Joint / Sensor Contract Proposal

## 1. 目标

G1.4 只定义 contract proposal，不直接大规模实现 joint / sensor / trigger。

目标是提前固定 facade 语义、snapshot 输出、diagnostics 口径和 provider adapter 边界，避免后续接 Rapier joint / sensor 时把底层 runtime object 暴露给业务侧。

## 2. 边界原则

- 业务侧只能看到稳定 definition / snapshot / diagnostics。
- 不暴露 Rapier `World` / `RigidBody` / `Collider` / `ImpulseJoint` / `MultibodyJoint`。
- joint / sensor lifecycle 必须跟随 `PhysicsWorld` start / step / stop。
- provider 可以返回观测数据，但只能是可序列化 snapshot。
- unsupported / degraded / invalid metadata 必须进入结构化 diagnostics。

## 3. Joint Contract 草案

建议新增定义：

- `PhysicsJointDefinition`
- `PhysicsJointSnapshot`
- `PhysicsProviderJointContext`
- `PhysicsProviderJointState`

首批 joint kind：

- `fixed`
- `revolute`
- `prismatic`

建议字段：

- `id`
- `worldId`
- `bodyAId`
- `bodyBId`
- `kind`
- `anchorA`
- `anchorB`
- `axis`
- `limits`
- `motor`

首批 snapshot 输出：

- `active`
- `runtimeBindingActive`
- `bodyAId`
- `bodyBId`
- `kind`
- `providerState`

provider state 建议只包含：

- `impulse`
- `position`
- `velocity`
- `limitActive`
- `motorActive`
- `backendId`
- `stepCount`

## 4. Sensor / Trigger Contract 草案

建议先把 sensor 作为 body/collider metadata，而不是单独 runtime object：

- `PhysicsBodySensorDefinition`
- `PhysicsBodySensorSnapshot`
- `PhysicsProviderSensorEvent`

建议字段：

- `enabled`
- `kind`
- `eventMode`
- `collisionMemberships`
- `collisionFilters`

首批 sensor kind：

- `trigger`
- `overlap`

provider event 建议：

- `sensorBodyId`
- `otherBodyId`
- `phase`
- `backendId`
- `stepCount`

`phase` 与 contact 语义保持一致：

- `started`
- `persisted`
- `ended`

## 5. Diagnostics 草案

建议新增或复用以下错误语义：

- joint 引用未知 body
- joint 跨 world 引用 body
- joint axis 非法
- joint limits 非法
- joint motor 参数非法
- sensor filter 非法
- provider 不支持指定 joint kind
- provider 不支持 sensor event reporting

建议 diagnostics context 必须包含：

- `worldId`
- `jointId` 或 `bodyId`
- `backendId`
- `providerAttached`
- `activeBackend`

## 6. Provider Adapter 边界

provider 可新增可选方法：

- `createJoint(context)`
- `disposeJoint(context)`

provider step 可扩展返回：

- `jointStates`
- `sensorEvents`

所有返回值必须由 `PhysicsManager` 校验后写入 snapshot。

## 7. 建议落地顺序

1. 先实现 type-only / manager validation scaffold。
2. 再实现 fake provider tests，覆盖 invalid metadata / provider result validation。
3. 再接 Rapier fixed joint 最小路径。
4. 再接 sensor trigger event 最小路径。
5. 最后接 browser hardening fixture。

## 8. 暂不实现范围

- 不做 raw Rapier joint handle 暴露。
- 不做 arbitrary joint graph escape hatch。
- 不做 runtime callback 直接透传。
- 不做未校验 provider event passthrough。
