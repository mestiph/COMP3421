# Hearth API

Base URL：`http://localhost:3000/api`

请求与响应均为 JSON。错误统一返回：

```json
{ "error": "message" }
```

需要登录的接口须带请求头：

```
Authorization: Bearer <token>
```

token 由注册 / 登录返回，有效期 7 天。

---

## Auth

### POST `/auth/register`

请求体：

```json
{ "username": "naomi", "password": "secret123" }
```

- `username` 至少 3 字符，唯一
- `password` 至少 6 字符

`201`：

```json
{ "token": "eyJ...", "user": { "id": 3, "username": "naomi" } }
```

`400` 参数不合法；`409` 用户名已存在。

### POST `/auth/login`

请求体同上。`200` 返回结构同注册。`401` 用户名或密码错误。

### GET `/auth/me` （需登录）

`200`：

```json
{ "user": { "id": 3, "username": "naomi" } }
```

---

## Recipes

### GET `/recipes`

Query 参数：

| 名称 | 示例 | 说明 |
| --- | --- | --- |
| `q` | `egg` | 标题模糊匹配，不区分大小写 |
| `ingredients` | `tomato,egg` | 逗号分隔，建议小写 |
| `sort` | `featured` \| `quick` \| `az` | 默认 `featured` |

排序定义：

- `featured`：`is_featured` 为真的排前，其后按 id 升序
- `quick`：按 `minutes` 升序，同值时按标题
- `az`：按标题字母序

食材匹配规则：关键词与食材名整词相同，或作为食材名中的一个词出现。`chicken` 可匹配 `chicken thigh`，`egg` 不匹配 `eggplant`。

食材逻辑：先取"包含全部关键词"的结果；若为空，自动改为"包含任意关键词"。

`200`：

```json
{
  "recipes": [
    {
      "id": 1,
      "title": "Tomato & Egg Stir-fry",
      "blurb": "...",
      "minutes": 15,
      "serves": 2,
      "image": "",
      "is_favorited": false
    }
  ],
  "match": "all",
  "total": 8
}
```

`match` 取值：

| 值 | 含义 |
| --- | --- |
| `all` | 每个关键词都在每道返回的菜中 |
| `partial` | "全部包含"无结果，当前结果为"包含任意关键词" |
| `none` | 未使用食材筛选 |

列表项只含上述 7 个字段，不含 `ingredients`、`steps`。

`image` 为站点相对路径（如 `/uploads/xxx.png`），可能为空字符串。

### GET `/recipes/:id`

`200`：

```json
{
  "id": 2,
  "title": "Braised Pork Rice",
  "blurb": "...",
  "minutes": 90,
  "serves": 4,
  "image": "",
  "is_favorited": false,
  "is_featured": true,
  "ingredients": ["pork belly", "shallot", "soy sauce"],
  "steps": ["Blanch the pork belly.", "..."]
}
```

`400` id 非法；`404` 不存在。

### POST `/recipes` （需登录）

```json
{
  "title": "Test Pancakes",
  "blurb": "quick test",
  "minutes": 12,
  "serves": 2,
  "image": "",
  "ingredients": ["flour", "milk", "egg"],
  "steps": ["Mix everything.", "Fry on medium heat."]
}
```

- 仅 `title` 必填
- `minutes` 默认 0，`serves` 默认 1
- 食材统一转小写并去重

`201` 返回完整详情，结构同 `GET /recipes/:id`。

### DELETE `/recipes/:id` （需登录）

`204` 无响应体。`403` 非本人创建；`404` 不存在。

---

## Uploads

### POST `/api/uploads` （需登录）

`Content-Type: multipart/form-data`，文件字段名固定为 `image`。

| 项 | 规则 |
| --- | --- |
| 允许类型 | `.jpg` `.jpeg` `.png` `.webp` `.gif`（按扩展名判断） |
| 大小上限 | 5 MB |
| 存储位置 | 服务器 `backend/uploads/` |

`201`：

```json
{ "url": "/uploads/1795515586990-d82963f5ef0a.png" }
```

`url` 为站点相对路径，图片可直接 `GET` 该路径访问（返回 `image/png` 等，非 JSON）。

`400` 未带文件 / 字段名不是 `image` / 类型不允许 / 超过 5 MB：

```json
{ "error": "Only jpg, png, webp, gif are allowed" }
```

`401` 未登录。

用法：先调用本接口拿到 `url`，再把该 `url` 原样作为 `image` 字段传给 `POST /recipes`；也可在之后单独保存。

---

## Favorites

### POST `/recipes/:id/favorite` （需登录）

`200`：

```json
{ "is_favorited": true }
```

重复调用不报错。`404` 菜谱不存在。

### DELETE `/recipes/:id/favorite` （需登录）

`200`：

```json
{ "is_favorited": false }
```

### GET `/favorites` （需登录）

```json
{ "recipes": [ { "id": 2, "title": "Garlic Butter Chicken", "...": "..." } ], "total": 1 }
```

列表项字段同 `GET /recipes`，按收藏时间倒序。

---

## Misc

### GET `/health`

```json
{ "ok": true }
```

---

## 状态码

| 码 | 含义 |
| --- | --- |
| 200 / 201 / 204 | 成功 / 创建成功 / 删除成功 |
| 400 | 参数不合法或 JSON 解析失败 |
| 401 | 未登录或 token 失效 |
| 403 | 无权限 |
| 404 | 资源不存在 |
| 409 | 用户名冲突 |
| 500 | 服务端错误 |

---

## 尚未提供的接口

- 编辑菜谱（PATCH）
