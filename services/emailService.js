const { Resend } = require('resend');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { isTestEmail } = require('../utils/testAccounts');

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = 'AllSherut <contact@allsherut.com>';

class EmailService {
  constructor() {
    this.logoUrl = 'https://allsherut.com/images/logo-email-as.png';
  }

  generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  // ============================================
  // HEADER & FOOTER COMMUNS
  // ============================================

getEmailHeader(subtitle = '') {
  return `
    <!DOCTYPE html>
    <html dir="rtl" lang="he">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="font-family: 'Heebo', Arial, sans-serif; background: #F5F7FA; margin: 0; padding: 20px; direction: rtl;">
      <div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 20px; overflow: hidden; box-shadow: 0 8px 30px rgba(15,42,68,0.12);">
        <div style="background: linear-gradient(135deg, #0F2A44 0%, #1A5490 100%); padding: 28px 40px; text-align: center;">
          <div style="display: inline-block; background: white; border-radius: 14px; padding: 10px 22px; margin-bottom: ${subtitle ? '14px' : '0'};">
            <img src="${this.logoUrl}" alt="AllSherut" style="width: 160px; height: auto; display: block;" />
          </div>
          ${subtitle ? `<div style="color: rgba(255,255,255,0.95); font-size: 16px; font-weight: 600; font-family: Arial, sans-serif; margin-top: 0;">${subtitle}</div>` : ''}
        </div>
  `;
}

  getEmailFooter() {
    return `
          <!-- Footer -->
          <div style="background: #F5F7FA; padding: 20px 40px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="margin: 0; color: #94a3b8; font-size: 12px; font-family: Arial, sans-serif;">AllSherut &mdash; כל השירותים במקום אחד</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  // ============================================
  // TEMPLATE: Reset Password
  // ============================================
  getResetPasswordTemplate(resetUrl, userName) {
    return `
      ${this.getEmailHeader('🔐 איפוס סיסמה')}
          <div style="padding: 40px; text-align: right; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px;">שלום ${userName},</h2>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px;">
              קיבלנו בקשה לאיפוס הסיסמה של החשבון שלך ב-AllSherut.
              <br>לאיפוס הסיסמה, לחץ על הכפתור למטה:
            </p>

            <div style="text-align: center; margin: 30px 0;">
              <a href="${resetUrl}" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">
                איפוס סיסמה
              </a>
            </div>

            <div style="background: #fef3c7; border-right: 3px solid #f59e0b; color: #92400e; padding: 14px 18px; border-radius: 10px; margin: 25px 0; font-size: 14px;">
              <strong>⚠️ חשוב:</strong> הקישור תקף למשך 24 שעות בלבד. אם לא ביקשת איפוס סיסמה, התעלם מהמייל הזה.
            </div>

            <div style="height: 1px; background: #e2e8f0; margin: 25px 0;"></div>

            <p style="font-size: 13px; color: #94a3b8;">
              אם הכפתור לא עובד, העתק והדבק את הקישור:
              <br><a href="${resetUrl}" style="color: #1A5490; word-break: break-all;">${resetUrl}</a>
            </p>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Review Verification
  // ============================================
  getReviewVerificationTemplate(verificationCode, userName, serviceType) {
    const serviceNames = {
      'cleaning': 'ניקיון', 'gardening': 'גינון', 'babysitting': 'בייביסיטר',
      'petcare': 'שמירת חיות', 'tutoring': 'שיעורים פרטיים', 'eldercare': 'עזרה לקשישים',
      'laundry': 'כביסה', 'property-management': 'ניהול דירות', 'propertymanagement': 'ניהול דירות', 'electrician': 'חשמלאי',
      'plumbing': 'אינסטלציה', 'air-conditioning': 'מיזוג אוויר', 'airconditioning': 'מיזוג אוויר', 'gas-technician': 'טכנאי גז', 'gastechnician': 'טכנאי גז',
      'drywall': 'גבס', 'carpentry': 'נגרות', 'home-organization': 'סידור בית', 'homeorganization': 'סידור בית',
      'event-entertainment': 'אירועים', 'evententertainment': 'אירועים', 'private-chef': 'שף פרטי', 'privatechef': 'שף פרטי', 'catering': 'קייטרינג', 'pastry': 'פירות ופטיסרי', 'painting': 'צביעה',
      'waterproofing': 'איטום', 'contractor': 'קבלן', 'aluminum': 'אלומיניום',
      'glass-works': 'זגגות', 'glassworks': 'זגגות', 'locksmith': 'מנעולן'
    };
    const serviceName = serviceNames[serviceType] || '';

    return `
      ${this.getEmailHeader('⭐ השארת ביקורת ודירוג')}
          <div style="padding: 40px; direction: rtl;">
            ${serviceName ? `<div style="text-align: center; margin-bottom: 20px;">
              <span style="display: inline-block; background: linear-gradient(135deg, #1A5490, #2F80ED); color: white; padding: 6px 18px; border-radius: 20px; font-size: 13px; font-weight: 700;">שירותי ${serviceName}</span>
            </div>` : ''}

            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${userName},</h2>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px; text-align: right;">
              תודה על הרצון להשאיר ביקורת ודירוג!
              <br>כדי להבטיח את איכות הביקורות, אנא השתמש בקוד האימות הבא:
            </p>

            <div style="background: linear-gradient(135deg, #EBF3FE 0%, #C8DFFB 100%); border: 2px solid #2F80ED; border-radius: 16px; padding: 28px; text-align: center; margin: 25px 0;">
              <div style="font-size: 38px; font-weight: 800; color: #0F2A44; letter-spacing: 10px; font-family: 'Courier New', monospace;">${verificationCode}</div>
              <div style="font-size: 13px; color: #1A5490; margin-top: 10px;">קוד אימות תקף ל-15 דקות</div>
            </div>

            <div style="background: #fef3c7; border-right: 3px solid #f59e0b; color: #92400e; padding: 14px 18px; border-radius: 10px; margin: 20px 0; font-size: 14px;">
              <strong>⚠️ חשוב:</strong> הקוד תקף למשך 15 דקות בלבד. אל תשתף את הקוד עם אחרים.
            </div>

            <div style="text-align: center; margin-top: 25px;">
              <p style="color: #64748b; font-size: 14px; line-height: 1.6;">
                💬 הביקורת שלך תעזור ללקוחות אחרים לקבל החלטה מושכלת
                <br>⭐ דירוגים אמינים משפרים את איכות השירות לכולם
              </p>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Review Confirmation
  // ============================================
  getReviewConfirmationTemplate(userName, serviceType) {
    const serviceNames = {
      'cleaning': 'ניקיון', 'gardening': 'גינון', 'babysitting': 'בייביסיטר',
      'petcare': 'שמירת חיות', 'tutoring': 'שיעורים פרטיים', 'eldercare': 'עזרה לקשישים',
      'laundry': 'כביסה', 'property-management': 'ניהול דירות', 'propertymanagement': 'ניהול דירות', 'electrician': 'חשמלאי',
      'plumbing': 'אינסטלציה', 'air-conditioning': 'מיזוג אוויר', 'airconditioning': 'מיזוג אוויר', 'gas-technician': 'טכנאי גז', 'gastechnician': 'טכנאי גז',
      'drywall': 'גבס', 'carpentry': 'נגרות', 'home-organization': 'סידור בית', 'homeorganization': 'סידור בית',
      'event-entertainment': 'אירועים', 'evententertainment': 'אירועים', 'private-chef': 'שף פרטי', 'privatechef': 'שף פרטי', 'catering': 'קייטרינג', 'pastry': 'פירות ופטיסרי', 'painting': 'צביעה',
      'waterproofing': 'איטום', 'contractor': 'קבלן', 'aluminum': 'אלומיניום',
      'glass-works': 'זגגות', 'glassworks': 'זגגות', 'locksmith': 'מנעולן'
    };
    const serviceName = serviceNames[serviceType] || '';

    return `
      ${this.getEmailHeader('🎉 תודה על הביקורת!')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${userName},</h2>

            <div style="background: linear-gradient(135deg, #EBF3FE 0%, #C8DFFB 100%); border: 2px solid #2F80ED; border-radius: 16px; padding: 30px; text-align: center; margin: 25px 0;">
              <div style="font-size: 48px; margin-bottom: 12px;">✅</div>
              <h3 style="color: #0F2A44; margin: 0 0 8px 0; font-size: 20px;">הביקורת נשלחה בהצלחה!</h3>
              <p style="color: #1A5490; margin: 0; font-size: 15px;">הביקורת שלך${serviceName ? ` על שירותי ${serviceName}` : ''} פורסמה באתר</p>
            </div>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 20px; text-align: right;">
              תודה רבה על הזמן שהשקעת בכתיבת הביקורת. חוות הדעת שלך חשובה מאוד ותעזור ללקוחות אחרים לקבל החלטות מושכלות.
            </p>

            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; padding: 14px 18px; border-radius: 10px; text-align: right;">
              <p style="margin: 0; color: #92400e; font-size: 14px;">
                💡 הביקורות האמינות שלך עוזרות לשפר את איכות השירותים לכל הקהילה
              </p>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Provider New Review Notification
  // ============================================
  getSubRatingsRows({ qualityRating, priceRating, availabilityRating, professionalismRating }) {
    const categories = [
      { label: 'יחס', value: qualityRating },
      { label: 'מחיר הוגן', value: priceRating },
      { label: 'זמינות ועמידה בזמנים', value: availabilityRating },
      { label: 'מקצועיות', value: professionalismRating }
    ].filter(c => c.value != null);

    if (categories.length === 0) return '';

    const rows = categories.map(c => `
      <tr>
        <td style="padding: 4px 0; text-align: right; color: #2D3748; font-size: 14px;">${c.label}</td>
        <td style="padding: 4px 0; text-align: left; color: #f59e0b; font-size: 14px; white-space: nowrap;">${c.value}/10</td>
      </tr>
    `).join('');

    return `
      <table style="width: 100%; border-collapse: collapse; margin: 10px 0; direction: rtl;">
        ${rows}
      </table>
    `;
  }

  getProviderNewReviewNotificationTemplate(providerData) {
    const { providerName, providerTitle, rating, qualityRating, priceRating, availabilityRating, professionalismRating, reviewerName, comment, title, serviceType } = providerData;

    const serviceNames = {
      'cleaning': 'ניקיון', 'gardening': 'גינון', 'babysitting': 'בייביסיטר',
      'petcare': 'שמירת חיות', 'tutoring': 'שיעורים פרטיים', 'eldercare': 'עזרה לקשישים',
      'laundry': 'כביסה', 'property-management': 'ניהול דירות', 'propertymanagement': 'ניהול דירות', 'electrician': 'חשמלאי',
      'plumbing': 'אינסטלציה', 'air-conditioning': 'מיזוג אוויר', 'airconditioning': 'מיזוג אוויר', 'gas-technician': 'טכנאי גז', 'gastechnician': 'טכנאי גז',
      'drywall': 'גבס', 'carpentry': 'נגרות', 'home-organization': 'סידור בית', 'homeorganization': 'סידור בית',
      'event-entertainment': 'אירועים', 'evententertainment': 'אירועים', 'private-chef': 'שף פרטי', 'privatechef': 'שף פרטי', 'catering': 'קייטרינג', 'pastry': 'פירות ופטיסרי', 'painting': 'צביעה',
      'waterproofing': 'איטום', 'contractor': 'קבלן', 'aluminum': 'אלומיניום',
      'glass-works': 'זגגות', 'glassworks': 'זגגות', 'locksmith': 'מנעולן'
    };
    const serviceName = serviceNames[serviceType] || '';
    const starsOut5 = Math.round(rating / 2);
    const starsDisplay = '★'.repeat(starsOut5) + '☆'.repeat(5 - starsOut5);

    return `
      ${this.getEmailHeader('💬 ביקורת חדשה!')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${providerName},</h2>

            <div style="background: #E8EEF5; border: 2px solid #1A5490; border-radius: 16px; padding: 22px; margin: 20px 0; text-align: right;">
              <h3 style="margin: 0 0 10px 0; color: #0F2A44; font-size: 17px;">📋 ביקורת חדשה על השירות שלך</h3>
              <p style="margin: 0; font-size: 15px; color: #2D3748;">
                לקוח השאיר ביקורת על <strong>"${providerTitle}"</strong>${serviceName ? ` - שירותי ${serviceName}` : ''}.
              </p>
            </div>

            <div style="background: #F5F7FA; border-radius: 14px; padding: 20px; margin: 20px 0; border: 1px solid #e2e8f0;">
              <div style="text-align: right; margin-bottom: 12px;">
                <strong style="color: #2D3748;">לקוח:</strong> ${reviewerName}
              </div>
              <div style="margin-bottom: 12px;">
                <span style="font-size: 22px; color: #f59e0b;">${starsDisplay}</span>
                <span style="color: #64748b; font-size: 14px; margin-right: 8px;">(${rating}/10)</span>
              </div>
              ${this.getSubRatingsRows({ qualityRating, priceRating, availabilityRating, professionalismRating })}
              ${title ? `<div style="margin: 10px 0; text-align: right;"><strong>כותרת:</strong> ${title}</div>` : ''}
              <div style="background: white; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; font-style: italic; color: #2D3748; text-align: right; line-height: 1.6;">
                "${comment}"
              </div>
            </div>

            <div style="text-align: center; margin: 30px 0;">
              <p style="color: #2D3748; font-size: 15px; margin-bottom: 16px;">תוכל להגיב על הביקורת מהאזור אישי שלך</p>
              <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">
                עבור לאזור אישי שלך
              </a>
            </div>

            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; padding: 14px 18px; border-radius: 10px;">
              <p style="margin: 0; color: #92400e; font-size: 13px; text-align: right;">
                <strong>💡 טיפ:</strong> תגובה מקצועית ואמפתית יכולה להראות ללקוחות עתידיים שאתה אכפת ומשתפר.
              </p>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Welcome
  // ============================================
  getWelcomeTemplate(userName, userRole) {
    const roleText = userRole === 'provider' ? 'ספק שירות' : 'לקוח';

    return `
      ${this.getEmailHeader('🎉 ברוכים הבאים!')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${userName},</h2>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px; text-align: right;">
              ברוכים הבאים למשפחת AllSherut! אנחנו שמחים שהצטרפת אלינו כ${roleText}.
            </p>

            ${userRole === 'provider' ? `
              <div style="background: #EBF3FE; border-radius: 14px; padding: 22px; margin-bottom: 25px; border: 1px solid #91BEF7;">
                <h3 style="color: #0F2A44; margin: 0 0 12px 0; font-size: 17px; text-align: right;">כספק שירות, אתה יכול עכשיו:</h3>
                <ul style="text-align: right; color: #2D3748; line-height: 2; padding-right: 20px; margin: 0;">
                  <li>ליצור פרופיל מקצועי משלך</li>
                  <li>לקבל פניות מלקוחות באזור שלך</li>
                  <li>לבנות מוניטין ולקבל ביקורות</li>
                  <li>להרוויח בגמישות מלאה</li>
                </ul>
              </div>
            ` : `
              <div style="background: #E8EEF5; border-radius: 14px; padding: 22px; margin-bottom: 25px; border: 1px solid #C5D4E8;">
                <h3 style="color: #0F2A44; margin: 0 0 12px 0; font-size: 17px; text-align: right;">כלקוח, אתה יכול עכשיו:</h3>
                <ul style="text-align: right; color: #2D3748; line-height: 2; padding-right: 20px; margin: 0;">
                  <li>לחפש ספקי שירות מקצועיים באזור שלך</li>
                  <li>לקרוא ביקורות והמלצות</li>
                  <li>ליצור קשר ישיר עם ספקים</li>
                  <li>לקבל שירות איכותי ומהימן</li>
                </ul>
              </div>
            `}

            <div style="text-align: center;">
              <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">
                התחל עכשיו
              </a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Contact Email
  // ============================================
  getContactEmailTemplate(formData) {
    const { name, email, phone, subject, message } = formData;
    const timestamp = new Date().toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    return `
      ${this.getEmailHeader('📩 הודעה חדשה')}
          <div style="padding: 40px; direction: rtl;">
            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; color: #92400e; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">
              📅 התקבל ב: ${timestamp}
            </div>

            ${this._contactField('שם השולח', name)}
            ${this._contactField('כתובת אימייל', `<a href="mailto:${email}" style="color: #1A5490; text-decoration: none;">${email}</a>`)}
            ${phone ? this._contactField('מספר טלפון', `<a href="tel:${phone}" style="color: #2F80ED; text-decoration: none;">${phone}</a>`) : ''}
            ${this._contactField('נושא הפניה', subject)}

            <div style="margin-bottom: 20px; padding: 18px; background: #E8EEF5; border-radius: 12px; border-right: 3px solid #1A5490;">
              <div style="font-weight: 700; color: #0F2A44; font-size: 13px; margin-bottom: 8px; text-align: right;">תוכן ההודעה</div>
              <div style="font-size: 15px; color: #2D3748; white-space: pre-wrap; line-height: 1.7; text-align: right;">${message}</div>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  _contactField(label, value) {
    return `
      <div style="margin-bottom: 16px; padding: 16px; background: #F5F7FA; border-radius: 12px; border-right: 3px solid #1A5490;">
        <div style="font-weight: 700; color: #0F2A44; font-size: 13px; margin-bottom: 6px; text-align: right;">${label}</div>
        <div style="font-size: 15px; color: #2D3748; text-align: right;">${value}</div>
      </div>
    `;
  }

  // ============================================
  // TEMPLATE: Thank You
  // ============================================
  getThankYouTemplate(name, subject) {
    return `
      ${this.getEmailHeader('🎉 תודה על פנייתך!')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${name},</h2>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px; text-align: right;">
              תודה שפנית אלינו בנושא "<strong>${subject}</strong>".
              <br>קיבלנו את הודעתך ונחזור אליך בהקדם האפשרי.
            </p>

            <div style="background: #E8EEF5; border: 2px solid #1A5490; border-radius: 14px; padding: 20px; text-align: center;">
              <strong style="color: #0F2A44; font-size: 16px;">⚡ זמן מענה צפוי: 2-4 שעות</strong>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATES: Trial / Subscription
  // ============================================
  async sendTrialExpiringSoonEmail(user) {
    const subject = '7 ימים נותרו לתקופת הניסיון שלך - AllSherut';
    const html = `
      ${this.getEmailHeader('⏱️ תקופת הניסיון מסתיימת בקרוב')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${user.first_name},</h2>
            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 20px; text-align: right;">
              תקופת הניסיון החינמית שלך מסתיימת בעוד <strong>7 ימים</strong>.
            </p>
            <p style="text-align: right; color: #2D3748;"><strong>תאריך סיום:</strong> ${new Date(user.premium_until).toLocaleDateString('he-IL')}</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${process.env.FRONTEND_URL}/billing" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">שדרג למנוי בתשלום</a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
    return this._sendMail(user.email, subject, html);
  }

  async sendTrialExpiringUrgentEmail(user) {
    const subject = '⚠️ רק 3 ימים נותרו לתקופת הניסיון - AllSherut';
    const html = `
      ${this.getEmailHeader('⚠️ דחוף: 3 ימים נותרו!')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${user.first_name},</h2>
            <div style="background: #fef3c7; border-right: 3px solid #f59e0b; padding: 16px 18px; border-radius: 10px; margin-bottom: 20px;">
              <strong style="color: #92400e;">תקופת הניסיון שלך מסתיימת בעוד 3 ימים בלבד!</strong>
            </div>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${process.env.FRONTEND_URL}/billing" style="display: inline-block; background: linear-gradient(135deg, #ef4444 0%, #f59e0b 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px;">שדרג עכשיו</a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
    return this._sendMail(user.email, subject, html);
  }

  async sendSubscriptionExpiredEmail(user) {
    const subject = 'תקופת הניסיון שלך הסתיימה - AllSherut';
    const html = `
      ${this.getEmailHeader('📢 תקופת הניסיון הסתיימה')}
          <div style="padding: 40px; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px; text-align: right;">שלום ${user.first_name},</h2>
            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px; text-align: right;">
              תקופת הניסיון החינמית שלך הסתיימה.
              <br>כדי להמשיך ליהנות מכל היתרונות - חדש את המנוי שלך עכשיו.
            </p>
            <div style="background: #fef3c7; border-right: 3px solid #f59e0b; padding: 14px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; color: #92400e;">
              <strong>⚠️ חשוב:</strong> הפרופיל שלך כבר לא מופיע בתוצאות החיפוש. חידוש המנוי יחזיר אותך לפעילות מלאה תוך דקות.
            </div>
            <div style="text-align: center;">
              <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/billing" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">חדש מנוי</a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
    return this._sendMail(user.email, subject, html);
  }

  // ============================================
  // TEMPLATES: Subscription Cancellation / Deletion
  // ============================================
  getSubscriptionCancellationTemplate(firstName, deletionDate) {
    const formattedDate = new Date(deletionDate).toLocaleDateString('he-IL', { year: 'numeric', month: 'long', day: 'numeric' });

    return `
      ${this.getEmailHeader('⏱️ בקשת ביטול מנוי התקבלה')}
          <div style="padding: 40px; text-align: right; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px;">שלום ${firstName},</h2>

            <p style="font-size: 16px; line-height: 1.7; color: #2D3748; margin-bottom: 25px;">
              קיבלנו את בקשתך לביטול המנוי. אנחנו מצטערים לראות אותך עוזב! 😢
            </p>

            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; padding: 20px 18px; border-radius: 10px; margin-bottom: 25px;">
              <h3 style="color: #f59e0b; margin: 0 0 12px 0; font-size: 18px;">מה קורה עכשיו?</h3>
              <ul style="color: #2D3748; line-height: 1.9; padding-right: 20px; margin: 0;">
                <li>החשבון שלך ימשיך לפעול עד <strong>${formattedDate}</strong></li>
                <li>הפרופיל שלך יישאר גלוי ופעיל עד סוף התקופה</li>
                <li>ב-<strong>${formattedDate}</strong> החשבון יימחק אוטומטית ולצמיתות</li>
              </ul>
            </div>

            <div style="background: linear-gradient(135deg, #0F2A44 0%, #1A5490 100%); padding: 28px; border-radius: 14px; text-align: center; margin-bottom: 25px;">
              <div style="color: white; font-size: 20px; font-weight: 700; margin-bottom: 12px;">💡 שינית את דעתך?</div>
              <div style="color: rgba(255,255,255,0.9); font-size: 14px; margin-bottom: 20px;">
                תוכל לבטל את בקשת המחיקה בכל עת לפני ${formattedDate}
              </div>
              <a href="${process.env.FRONTEND_URL}/dashboard" style="display: inline-block; background: white; color: #2F80ED; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px;">
                ביטול בקשת המחיקה
              </a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  getDeletionCancelledTemplate(firstName) {
    return `
      ${this.getEmailHeader('✅ המנוי שלך ממשיך!')}
          <div style="padding: 40px; text-align: right; direction: rtl;">
            <h2 style="color: #0F2A44; margin: 0 0 20px 0; font-size: 22px;">שלום ${firstName},</h2>

            <div style="background: #EBF3FE; border-right: 3px solid #2F80ED; padding: 20px 18px; border-radius: 10px; margin-bottom: 25px;">
              <h3 style="color: #0F2A44; margin: 0 0 10px 0; font-size: 20px;">🎉 שמחים שנשארת איתנו!</h3>
              <p style="color: #2D3748; line-height: 1.7; margin: 0; font-size: 15px;">
                בקשת המחיקה שלך בוטלה בהצלחה. החשבון שלך ממשיך לפעול באופן רגיל.
              </p>
            </div>

            <div style="text-align: center; margin: 30px 0;">
              <a href="${process.env.FRONTEND_URL}/dashboard" style="display: inline-block; background: linear-gradient(135deg, #0F2A44 0%, #2F80ED 100%); color: white; padding: 14px 36px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 15px rgba(47,128,237,0.3);">
                מעבר לדאשבורד
              </a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Lead Notification (client left phone number)
  // ============================================
  getLeadNotificationTemplate({ clientPhone, providerName, serviceName, action }) {
    const timestamp = new Date().toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const actionLabel = action === 'whatsapp' ? 'וואטסאפ' : 'שיחת טלפון';

    return `
      ${this.getEmailHeader('📞 ליד חדש מהאתר')}
          <div style="padding: 40px; direction: rtl;">
            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; color: #92400e; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">
              📅 התקבל ב: ${timestamp}
            </div>

            ${this._contactField('מספר טלפון של הלקוח', `<a href="tel:${clientPhone}" style="color: #2F80ED; text-decoration: none; font-weight: 700;">${clientPhone}</a>`)}
            ${this._contactField('פעולה שנבחרה', actionLabel)}
            ${providerName ? this._contactField('ספק השירות', providerName) : ''}
            ${serviceName ? this._contactField('סוג השירות', serviceName) : ''}
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: New Provider Registration (admin approval)
  // ============================================
  getNewProviderNotificationTemplate({ name, phone, email, serviceType, approveUrl, rejectUrl, isAdditionalService }) {
    const timestamp = new Date().toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    return `
      ${this.getEmailHeader(isAdditionalService ? '🆕 ספק קיים הוסיף תחום שירות - נדרש אישור' : '🆕 ספק חדש נרשם - נדרש אישור')}
          <div style="padding: 40px; direction: rtl;">
            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; color: #92400e; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">
              📅 ${isAdditionalService ? 'תחום נוסף ב' : 'נרשם ב'}: ${timestamp}
            </div>
            ${isAdditionalService ? `<div style="background: #eff6ff; border-right: 3px solid #2563eb; color: #1e3a8a; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">ℹ️ ספק קיים ומאושר הוסיף תחום שירות נוסף. התחום החדש דורש אישור נפרד לפני שיוצג באתר.</div>` : ''}

            ${this._contactField('שם', name)}
            ${this._contactField('טלפון', `<a href="tel:${phone}" style="color: #2F80ED; text-decoration: none; font-weight: 700;">${phone}</a>`)}
            ${this._contactField('אימייל', `<a href="mailto:${email}" style="color: #1A5490; text-decoration: none;">${email}</a>`)}
            ${this._contactField('תחום', serviceType)}

            <div style="text-align: center; margin: 35px 0 10px;">
              <a href="${approveUrl}" style="display: inline-block; background: linear-gradient(135deg, #16a34a 0%, #22c55e 100%); color: white; padding: 14px 32px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; margin: 0 8px; box-shadow: 0 4px 15px rgba(34,197,94,0.3);">
                ✅ אשר פרופיל
              </a>
              <a href="${rejectUrl}" style="display: inline-block; background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%); color: white; padding: 14px 32px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; margin: 0 8px; box-shadow: 0 4px 15px rgba(239,68,68,0.3);">
                ❌ דחה פרופיל
              </a>
            </div>
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // TEMPLATE: Provider profile reached 100%
  // ============================================
  getProfileCompletedNotificationTemplate({ name, phone, email, serviceType }) {
    const timestamp = new Date().toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    return `
      ${this.getEmailHeader('✅ פרופיל ספק הושלם ב-100%')}
          <div style="padding: 40px; direction: rtl;">
            <div style="background: #f0fdf4; border-right: 3px solid #16a34a; color: #166534; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">
              📅 הושלם ב: ${timestamp}
            </div>
            <p style="color: #374151; font-size: 15px; line-height: 1.7; margin: 0 0 25px;">
              הספק הבא מילא את כל שדות הפרופיל (תמונה, גלריה, ניסיון, תיאור, שפות) והפרופיל עבר אוטומטית לסטטוס "מאומת".
            </p>

            ${this._contactField('שם', name)}
            ${this._contactField('טלפון', `<a href="tel:${phone}" style="color: #2F80ED; text-decoration: none; font-weight: 700;">${phone}</a>`)}
            ${this._contactField('אימייל', `<a href="mailto:${email}" style="color: #1A5490; text-decoration: none;">${email}</a>`)}
            ${this._contactField('תחום', serviceType)}
          </div>
      ${this.getEmailFooter()}
    `;
  }

  // ============================================
  // MÉTHODES D'ENVOI
  // ============================================

  async _sendMail(to, subject, html) {
    try {
      const { data, error } = await resend.emails.send({
        from: FROM,
        to: [to],
        subject,
        html
      });
      if (error) {
        console.error(`❌ Failed to send email to ${to}:`, error);
        return { success: false, error: error.message };
      }
      console.log(`✅ Email sent to ${to}: ${data.id}`);
      return { success: true, messageId: data.id };
    } catch (err) {
      console.error(`❌ Failed to send email to ${to}:`, err);
      return { success: false, error: err.message };
    }
  }

  async sendResetPasswordEmail(email, resetToken, userName) {
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password/${resetToken}`;
    return this._sendMail(email, 'איפוס סיסמה - AllSherut', this.getResetPasswordTemplate(resetUrl, userName));
  }

  async sendReviewVerificationEmail(email, verificationCode, userName, serviceType) {
    return this._sendMail(email, 'אימות אימייל לביקורת - AllSherut', this.getReviewVerificationTemplate(verificationCode, userName, serviceType));
  }

  async sendReviewConfirmationEmail(email, userName, serviceType) {
    return this._sendMail(email, 'תודה על הביקורת - AllSherut 🌟', this.getReviewConfirmationTemplate(userName, serviceType));
  }

  async sendProviderNewReviewNotification(providerEmail, providerData) {
    return this._sendMail(providerEmail, `💬 ביקורת חדשה התקבלה (${providerData.rating}⭐) - AllSherut`, this.getProviderNewReviewNotificationTemplate(providerData));
  }

  async sendWelcomeEmail(email, userName, userRole) {
    return this._sendMail(email, 'ברוכים הבאים ל-AllSherut! 🎉', this.getWelcomeTemplate(userName, userRole));
  }

  async sendContactEmail(formData) {
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    try {
      const { data, error } = await resend.emails.send({
        from: FROM,
        to: [adminEmail],
        replyTo: formData.email,
        subject: `AllSherut - פניה חדשה: ${formData.subject}`,
        html: this.getContactEmailTemplate(formData)
      });
      if (error) {
        console.error('❌ Failed to send contact email:', error);
        return { success: false, error: error.message };
      }
      console.log('✅ Contact email sent:', data.id);
      return { success: true, messageId: data.id };
    } catch (err) {
      console.error('❌ Failed to send contact email:', err);
      return { success: false, error: err.message };
    }
  }

  async sendThankYouEmail(formData) {
    return this._sendMail(formData.email, 'תודה על פנייתך - AllSherut', this.getThankYouTemplate(formData.name, formData.subject));
  }

  async sendSubscriptionCancellationEmail(email, firstName, deletionDate) {
    return this._sendMail(email, '⏱️ בקשת ביטול מנוי התקבלה - AllSherut', this.getSubscriptionCancellationTemplate(firstName, deletionDate));
  }

  async sendDeletionCancelledEmail(email, firstName) {
    return this._sendMail(email, '✅ המנוי שלך ממשיך - AllSherut', this.getDeletionCancelledTemplate(firstName));
  }

  async sendLeadNotificationEmail({ clientPhone, providerName, serviceName, action }) {
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    return this._sendMail(
      adminEmail,
      `📞 ליד חדש${providerName ? ` - ${providerName}` : ''}`,
      this.getLeadNotificationTemplate({ clientPhone, providerName, serviceName, action })
    );
  }

  async sendNewProviderNotificationEmail({ providerId, name, phone, email, serviceType, isAdditionalService }) {
    // Compte de test (e-mail contenant binou/test) : aucune alerte admin
    if (isTestEmail(email)) { console.log('[email] alerte admin ignorée (compte de test)'); return { success: true, skipped: 'test' }; }
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    const makeToken = (action) => jwt.sign(
      { providerId, action, type: 'provider_verification' },
      config.jwt.secret,
      { expiresIn: '30d' }
    );

    const approveUrl = `${frontendUrl}/admin/verify-provider/${makeToken('approve')}`;
    const rejectUrl = `${frontendUrl}/admin/verify-provider/${makeToken('reject')}`;

    return this._sendMail(
      adminEmail,
      isAdditionalService ? `🆕 ספק קיים הוסיף תחום - ${name}` : `🆕 ספק חדש נרשם - ${name}`,
      this.getNewProviderNotificationTemplate({ name, phone, email, serviceType, approveUrl, rejectUrl, isAdditionalService })
    );
  }

  // Clients de référence donnés par un prestataire (pour la vérification manuelle). Privé : jamais affiché sur le site.
  async sendProviderReferencesEmail({ name, phone, email, serviceType, references }) {
    // Compte de test (e-mail contenant binou/test) : aucune alerte admin
    if (isTestEmail(email)) { console.log('[email] alerte admin ignorée (compte de test)'); return { success: true, skipped: 'test' }; }
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rows = references.map((r, i) => this._contactField(`לקוח ${i + 1}`, `${esc(r.name)} &nbsp;|&nbsp; <a href="tel:${esc(r.phone)}" style="color: #2F80ED; text-decoration: none; font-weight: 700;">${esc(r.phone)}</a>`)).join('');
    const html = `
      ${this.getEmailHeader('⭐ לקוחות מומלצים לאימות פרופיל')}
          <div style="padding: 40px; direction: rtl;">
            ${this._contactField('ספק', esc(name))}
            ${this._contactField('טלפון', esc(phone))}
            ${this._contactField('אימייל', esc(email))}
            ${this._contactField('תחום', esc(serviceType))}
            <h3 style="margin: 24px 0 8px; color:#0f2a44;">לקוחות מומלצים (${references.length})</h3>
            ${rows}
          </div>
      ${this.getEmailFooter()}
    `;
    return this._sendMail(adminEmail, `⭐ לקוחות מומלצים - ${name}`, html);
  }

  // Lead depuis la page /join : quelqu'un veut s'inscrire (aucun compte créé). Les champs viennent d'un visiteur : on les échappe.
  async sendProviderLeadEmail({ name, phone, email, serviceType, serviceLabel, language }) {
    // Compte de test (e-mail contenant binou/test) : aucune alerte admin
    if (isTestEmail(email)) { console.log('[email] alerte admin ignorée (compte de test)'); return { success: true, skipped: 'test' }; }
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const timestamp = new Date().toLocaleString('he-IL', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const waPhone = String(phone).replace(/^\+/, '').replace(/^0/, '972');
    const html = `
      ${this.getEmailHeader('🆕 מישהו התחיל הרשמה כספק')}
          <div style="padding: 40px; direction: rtl;">
            <div style="background: #fffbeb; border-right: 3px solid #f59e0b; color: #92400e; padding: 12px 18px; border-radius: 10px; margin-bottom: 25px; font-size: 14px; font-weight: 600;">
              📅 התקבל ב: ${timestamp}
            </div>
            ${this._contactField('שם', esc(name))}
            ${this._contactField('טלפון', `<a href="tel:${esc(phone)}" style="color: #2F80ED; text-decoration: none; font-weight: 700;">${esc(phone)}</a> &nbsp;|&nbsp; <a href="https://wa.me/${esc(waPhone)}" style="color: #16a34a; text-decoration: none; font-weight: 700;">WhatsApp</a>`)}
            ${this._contactField('אימייל', `<a href="mailto:${esc(email)}" style="color: #1A5490; text-decoration: none;">${esc(email)}</a>`)}
            ${this._contactField('תחום', esc(serviceLabel ? `${serviceLabel} (${serviceType})` : serviceType))}
            ${language ? this._contactField('שפת הדף', esc(language)) : ''}
            <p style="color:#64748b; font-size:13px; margin-top:20px;">שלב 1 של ההרשמה מדף /join. הוא ממשיך עכשיו לשלב 2 (סיסמה והשלמת הכרטיס). אם לא יסיים, יש לך את פרטי הקשר שלו.</p>
          </div>
      ${this.getEmailFooter()}
    `;
    return this._sendMail(adminEmail, `🆕 התחיל הרשמה - ${name}`, html);
  }

  async sendProfileCompletedNotificationEmail({ name, phone, email, serviceType }) {
    // Compte de test (e-mail contenant binou/test) : aucune alerte admin
    if (isTestEmail(email)) { console.log('[email] alerte admin ignorée (compte de test)'); return { success: true, skipped: 'test' }; }
    // Adresse demandée explicitement pour cette notification (indépendante d'ADMIN_EMAIL)
    const notifyEmail = 'allsherutcontact@gmail.com';
    return this._sendMail(
      notifyEmail,
      `✅ פרופיל הושלם ב-100% - ${name}`,
      this.getProfileCompletedNotificationTemplate({ name, phone, email, serviceType })
    );
  }

  // Alerte admin : erreur d'affichage rencontrée par un visiteur (voir routes/clientErrors.js).
  // Les champs viennent du navigateur d'un visiteur : on les échappe avant de les mettre dans le HTML.
  async sendClientErrorEmail({ message, stack, componentStack, url, language, userAgent, time }) {
    const adminEmail = process.env.ADMIN_EMAIL || 'allsherutcontact@gmail.com';
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const row = (label, value) => value
      ? `<tr><td style="padding:4px 12px 4px 0;color:#64748b;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:4px 0">${esc(value)}</td></tr>`
      : '';
    const block = (label, value) => value
      ? `<h4 style="margin:16px 0 4px">${label}</h4><pre style="background:#f1f5f9;padding:10px;border-radius:6px;white-space:pre-wrap;font-size:12px;direction:ltr;text-align:left">${esc(value)}</pre>`
      : '';
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;direction:ltr;text-align:left">
        <h2 style="color:#b91c1c">⚠️ Erreur sur le site AllSherut</h2>
        <p>Un visiteur a vu la page d'erreur de secours.</p>
        <table style="font-size:14px">
          ${row('Message', message)}
          ${row('Page', url)}
          ${row('Langue', language)}
          ${row('Navigateur', userAgent)}
          ${row('Heure (UTC)', time)}
        </table>
        ${block('Stack', stack)}
        ${block('Composants', componentStack)}
        <p style="color:#64748b;font-size:12px">Une même erreur n'est signalée qu'une fois toutes les 6 heures.</p>
      </div>`;
    return this._sendMail(adminEmail, `⚠️ Erreur site: ${String(message).slice(0, 80)}`, html);
  }

  async verifyConnection() {
    console.log('✅ Email service ready (Resend)');
    return true;
  }
}

module.exports = new EmailService();
