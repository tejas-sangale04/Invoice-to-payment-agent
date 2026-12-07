from dotenv import load_dotenv

load_dotenv()

from firebase_admin import auth
from app.services.firebase import init_firebase

# Initialize Firebase Admin SDK
init_firebase()

VALID_ROLES = {"staff", "manager", "admin"}

email = input("Enter user email: ").strip().lower()
role = input("Enter role (staff/manager/admin): ").strip().lower()

if role not in VALID_ROLES:
    print("Invalid role.")
    exit(1)

try:
    user = auth.get_user_by_email(email)

    if user.disabled:
        print("Account is disabled.")
        exit(1)

    if not user.email_verified:
        print("User email is not verified.")
        exit(1)

    claims = dict(user.custom_claims or {})
    claims["role"] = role

    auth.set_custom_user_claims(user.uid, claims)

    print("Role assigned successfully!")
    print(f"Email: {user.email}")
    print(f"UID: {user.uid}")
    print(f"Role: {role}")

except auth.UserNotFoundError:
    print("User not found.")

except Exception as err:
    print(f"Error: {err}")