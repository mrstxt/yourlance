from __future__ import annotations

"""Developer helper for the Freelancer CRM project.

Run the backend directly with:
    uvicorn backend.app.main:app --reload

This file is intentionally small because the real application lives in
backend/app and frontend/src.
"""


def main() -> None:
    print("Freelancer CRM scaffold is ready.")
    print("Backend:  cd backend && uvicorn app.main:app --reload")
    print("Frontend: cd frontend && npm install && npm run dev")


if __name__ == "__main__":
    main()
