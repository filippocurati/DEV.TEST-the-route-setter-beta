using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Middleware;

/// <summary>
/// Traduce i rifiuti previsti dell'anagrafica vie nel contratto ErrorResponse con il loro messaggio sicuro.
/// </summary>
public sealed class RouteOperationExceptionFilter : IExceptionFilter
{
    /// <summary>Gestisce solo <see cref="RouteOperationException"/>; le altre eccezioni proseguono verso il middleware.</summary>
    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not RouteOperationException rejection)
        {
            return;
        }

        var error = ApiErrors.Create(context.HttpContext, rejection.StatusCode, message: rejection.UserMessage);
        context.Result = new JsonResult(error) { StatusCode = rejection.StatusCode, ContentType = "application/json" };
        context.ExceptionHandled = true;
    }
}
