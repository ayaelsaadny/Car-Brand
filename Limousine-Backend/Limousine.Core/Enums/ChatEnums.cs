namespace Limousine.Core.Enums
{
    public enum ChatConversationStatus
    {
        Bot = 1,           // the AI answers
        WaitingHuman = 2,  // handed off, waiting for an admin to take over (the AI is silent)
        Human = 3,         // an admin took over (the AI is silent)
        Closed = 4
    }

    public enum ChatSender
    {
        Customer = 1,
        Bot = 2,
        Admin = 3,
        System = 4
    }
}
