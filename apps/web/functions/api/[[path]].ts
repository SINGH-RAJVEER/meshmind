// Keep cookies and WebAuthn on the Pages origin. Only /api/* invokes a Function.
export const onRequest = ({
    request,
    env,
}: {
    request: Request
    env: { API: { fetch(request: Request): Promise<Response> } }
}) => env.API.fetch(request)
