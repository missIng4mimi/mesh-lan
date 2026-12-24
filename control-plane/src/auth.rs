use hmac::{Hmac, Mac};
use sha2::Sha256;
use std::time::{SystemTime, UNIX_EPOCH};

type HmacSha256 = Hmac<Sha256>;

const TOKEN_TTL_SEC: u64 = 86400 * 7;

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// 签发无状态 HMAC-SHA256 Token，格式为 `<hex(user|exp)>.<hex(sig)>`。
pub fn sign_token(username: &str, secret: &str) -> Result<String, String> {
    let exp = now_unix() + TOKEN_TTL_SEC;
    let payload = format!("{username}|{exp}");
    let payload_hex = hex::encode(payload.as_bytes());
    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).map_err(|e| format!("hmac init: {e}"))?;
    mac.update(payload_hex.as_bytes());
    let sig_hex = hex::encode(mac.finalize().into_bytes());
    Ok(format!("{payload_hex}.{sig_hex}"))
}

/// 校验 Token 签名与有效期，成功返回用户名。
pub fn verify_token(token: &str, secret: &str) -> Result<String, String> {
    let (payload_hex, sig_hex) = token
        .split_once('.')
        .ok_or_else(|| "invalid token format".to_string())?;
    let sig_bytes = hex::decode(sig_hex).map_err(|_| "invalid token signature hex".to_string())?;

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).map_err(|e| format!("hmac init: {e}"))?;
    mac.update(payload_hex.as_bytes());
    mac.verify_slice(&sig_bytes)
        .map_err(|_| "invalid token signature".to_string())?;

    let payload_bytes =
        hex::decode(payload_hex).map_err(|_| "invalid token payload hex".to_string())?;
    let payload =
        String::from_utf8(payload_bytes).map_err(|_| "invalid token payload utf8".to_string())?;
    let (user, exp_str) = payload
        .rsplit_once('|')
        .ok_or_else(|| "invalid token payload structure".to_string())?;
    let exp: u64 = exp_str
        .parse()
        .map_err(|_| "invalid token expiry".to_string())?;

    if now_unix() > exp {
        return Err("token expired".to_string());
    }
    Ok(user.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sign_and_verify_token() {
        let secret = "super-secret-key";
        let token = sign_token("admin", secret).expect("sign should succeed");
        let user = verify_token(&token, secret).expect("verify should succeed");
        assert_eq!(user, "admin");

        assert!(verify_token(&token, "wrong-secret").is_err());

        let tampered = format!("{token}00");
        assert!(verify_token(&tampered, secret).is_err());
    }
}
