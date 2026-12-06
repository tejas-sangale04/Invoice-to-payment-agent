
import os
import smtplib
import ssl
import secrets

from email.message import EmailMessage
from email.utils import formataddr
from datetime import datetime


def generate_otp():
    return f"{secrets.randbelow(1000000):06d}"


def send_otp(email, otp, purpose):

    is_signup = purpose == "signup"

    subject = (
        "Verify your InvoiceFlow account"
        if is_signup
        else "Reset your InvoiceFlow password"
    )

    heading = (
        "Verify your email."
        if is_signup
        else "Reset your password."
    )

    description = (
        "Welcome to InvoiceFlow! You're one step away "
        "from smarter, AI-powered invoice management."
        if is_signup
        else "We received a request to reset your password. "
        "Use the verification code below to continue."
    )

    otp_boxes = "".join(
        f"""
        <td style="
            background-color: #eff6ff;
            border: 1px solid #bfdbfe;
            border-radius: 8px;
            padding: 14px 10px;
            text-align: center;
            font-size: 26px;
            font-weight: bold;
            color: #1d4ed8;
        ">
            {digit}
        </td>
        """
        for digit in otp
    )

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <body style="
        margin: 0;
        padding: 24px 10px;
        background-color: #eef2f7;
        font-family: Arial, sans-serif;
    ">

        <table role="presentation" width="100%"
               cellspacing="0" cellpadding="0">
            <tr>
                <td align="center">

                    <table role="presentation"
                           width="100%"
                           cellspacing="0"
                           cellpadding="0"
                           style="
                               max-width: 520px;
                               background-color: #ffffff;
                               border-radius: 16px;
                               overflow: hidden;
                           ">

                        <!-- Header -->
                        <tr>
                            <td style="
                                background-color: #0f172a;
                                padding: 30px;
                            ">
                                <h1 style="
                                    color: #ffffff;
                                    margin: 0;
                                    font-size: 28px;
                                ">
                                    Invoice<span style="
                                        color: #60a5fa;
                                    ">Flow</span>
                                </h1>

                                <p style="
                                    color: #94a3b8;
                                    font-size: 11px;
                                    letter-spacing: 2px;
                                    margin-bottom: 0;
                                ">
                                    INTELLIGENT ACCOUNTS PAYABLE
                                </p>
                            </td>
                        </tr>

                        <!-- Main content -->
                        <tr>
                            <td style="padding: 30px;">

                                <h2 style="
                                    color: #0f172a;
                                    font-size: 26px;
                                    margin-top: 0;
                                ">
                                    {heading}
                                </h2>

                                <p style="
                                    color: #475569;
                                    font-size: 15px;
                                    line-height: 1.7;
                                ">
                                    {description}
                                </p>

                                <p style="
                                    color: #64748b;
                                    font-size: 11px;
                                    font-weight: bold;
                                    letter-spacing: 1px;
                                    margin-top: 30px;
                                ">
                                    YOUR ONE-TIME VERIFICATION CODE
                                </p>

                                <!-- OTP boxes -->
                                <table role="presentation"
                                       width="100%"
                                       cellspacing="5"
                                       cellpadding="0">
                                    <tr>
                                        {otp_boxes}
                                    </tr>
                                </table>

                                <p style="
                                    color: #64748b;
                                    font-size: 13px;
                                    text-align: center;
                                    margin-top: 20px;
                                ">
                                    Expires in <b>5 minutes</b>
                                </p>

                                <hr style="
                                    border: none;
                                    border-top: 1px solid #e2e8f0;
                                    margin: 30px 0;
                                ">

                                <!-- Security notice -->
                                <p style="
                                    color: #334155;
                                    font-weight: bold;
                                    font-size: 14px;
                                ">
                                    Your security matters.
                                </p>

                                <p style="
                                    color: #64748b;
                                    font-size: 13px;
                                    line-height: 1.6;
                                ">
                                    Never share this code with anyone.
                                    If you didn't request this code,
                                    you can safely ignore this email.
                                </p>

                            </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                            <td align="center" style="
                                background-color: #f8fafc;
                                padding: 24px;
                            ">
                                <p style="
                                    font-weight: bold;
                                    color: #334155;
                                    margin: 0;
                                ">
                                    InvoiceFlow
                                </p>

                                <p style="
                                    color: #64748b;
                                    font-size: 12px;
                                ">
                                    Automate. Verify. Simplify.
                                </p>

                                <p style="
                                    color: #94a3b8;
                                    font-size: 11px;
                                ">
                                    &copy; {datetime.now().year}
                                    InvoiceFlow. All rights reserved.
                                </p>

                                <p style="
                                    color: #94a3b8;
                                    font-size: 11px;
                                ">
                                    This is an automated email.
                                </p>
                            </td>
                        </tr>

                    </table>

                </td>
            </tr>
        </table>

    </body>
    </html>
    """

    message = EmailMessage()

    message["From"] = formataddr((
        os.getenv("EMAIL_FROM_NAME", "InvoiceFlow"),
        os.environ["EMAIL_FROM"]
    ))

    message["To"] = email
    message["Subject"] = subject

    # Plain-text fallback
    message.set_content(
        f"Your InvoiceFlow verification code is {otp}. "
        "This code expires in 5 minutes."
    )

    # HTML email
    message.add_alternative(
        html_content,
        subtype="html"
    )

    with smtplib.SMTP(
        os.environ["SMTP_HOST"],
        int(os.environ["SMTP_PORT"]),
        timeout=15
    ) as server:

        server.starttls(
            context=ssl.create_default_context()
        )

        server.login(
            os.environ["SMTP_USERNAME"],
            os.environ["SMTP_PASSWORD"]
        )

        server.send_message(message)
