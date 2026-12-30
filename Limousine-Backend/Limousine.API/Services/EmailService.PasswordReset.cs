using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Services
{
    public partial class EmailService
    {
        public async Task<bool> SendPasswordResetAsync(string to, string link, bool french, CancellationToken cancellationToken = default)
        {
            var host = _configuration["EmailSettings:SmtpHost"]?.Trim();
            var port = int.TryParse(_configuration["EmailSettings:SmtpPort"], out var p) ? p : 587;
            var username = _configuration["EmailSettings:Username"]?.Trim();
            var password = _configuration["EmailSettings:Password"];
            var sender = _configuration["EmailSettings:SenderEmail"]?.Trim();
            if (string.IsNullOrWhiteSpace(sender)) sender = username;
            if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
                return false;

            try
            {
                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("OUDY Limousine", sender!));
                message.To.Add(MailboxAddress.Parse(to));
                message.Subject = french ? "Réinitialisez votre mot de passe OUDY" : "Reset your OUDY password";
                message.Body = new TextPart("plain")
                {
                    Text = french
                        ? $"Pour choisir un nouveau mot de passe, ouvrez ce lien (valide 30 minutes) :\n\n{link}\n\nSi vous n'avez rien demandé, ignorez ce message."
                        : $"To choose a new password, open this link (valid for 30 minutes):\n\n{link}\n\nIf you did not ask for this, ignore this email."
                };

                using var client = new SmtpClient { Timeout = 20000 };
                await client.ConnectAsync(host, port, port == 465 ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, cancellationToken);
                await client.AuthenticateAsync(username, password, cancellationToken);
                await client.SendAsync(message, cancellationToken);
                await client.DisconnectAsync(true, cancellationToken);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Password reset email could not be sent.");
                return false;
            }
        }
    }
}
