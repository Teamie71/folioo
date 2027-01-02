/** 휴대폰만 고른다. 태블릿은 PC로 본다. (Android 태블릿의 User-Agent에는 Mobile이 없다.) */
export const MOBILE_PHONE_PATTERN = /iPhone|iPod|Android.+Mobile/i;

export function isMobilePhone(userAgent: string | null) {
  return MOBILE_PHONE_PATTERN.test(userAgent ?? '');
}
